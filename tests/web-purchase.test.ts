import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openDb, migrateDb } from '@brique/core/db/client-helpers';
import { getOrCreateFingerprint } from '@brique/core/db/repo/fingerprints';
import { setFingerprint, upsertFromSource } from '@brique/core/db/repo/listings';
import { insertValuation } from '@brique/core/db/repo/valuations';
import { purchases } from '@brique/core/db/schema';
import type { Db } from '@brique/core/db/client';
import type { ListingInput, ParsedProduct, Valuation } from '@brique/core/types';

const state = vi.hoisted(() => ({ db: null as Db | null }));
vi.mock('@brique/core/config', () => ({ loadConfig: () => ({ tz: 'America/Sao_Paulo' }) }));
vi.mock('../apps/web/src/db', () => ({ webDb: () => state.db! }));

import { recordPurchaseAction } from '../apps/web/src/actions';

const product: ParsedProduct = {
  category: 'celular', brand: 'apple', model: 'iphone 12',
  variant: '128gb-desbloqueado', grade: 'B', matched: true,
};
const input: ListingInput = {
  source: 'olx', externalId: 'web-1', url: 'https://olx/a/web-1', title: 'iPhone 12 128GB',
  description: '', askingCents: 120_000, askingRaw: 'R$ 1.200,00', city: 'Curitiba', uf: 'PR',
  imageUrls: [], sellerRef: null, publishedAt: null,
};
const otherProduct: ParsedProduct = {
  category: 'notebook', brand: 'dell', model: 'xps 13',
  variant: 'i7-16gb', grade: 'A', matched: true,
};
const valuation = (fingerprintId: number, medianCents = 120_000): Valuation => ({
  fingerprintId, sampleSize: 5, medianCents, p25Cents: medianCents - 10_000, p75Cents: medianCents + 10_000,
  fairGrossCents: 102_000, delta: 0.85, liquidityDays: 10, liquiditySource: 'category-default',
  confidence: 'med', variantAgnostic: false, computedAt: new Date('2026-10-01T12:00:00Z'),
});

beforeEach(() => {
  state.db = openDb(':memory:').db;
  migrateDb(state.db);
});

describe('recordPurchaseAction', () => {
  it('congela a mediana da valuation do anuncio na compra registrada pelo painel', async () => {
    const db = state.db!;
    const fp = getOrCreateFingerprint(db, product);
    const listing = upsertFromSource(db, input, {
      parserVersion: 'test', fingerprintId: fp.id, seenAt: new Date('2026-10-01T12:00:00Z'),
    });
    insertValuation(db, fp.id, valuation(fp.id), []);

    const fd = new FormData();
    fd.set('listingId', String(listing.id));
    fd.set('label', 'iPhone 12 128GB');
    fd.set('category', 'celular');
    fd.set('paid', '980,00');
    fd.set('boughtAt', '2026-10-01');

    // next/cache só existe dentro do request; a escrita acontece antes dele.
    await recordPurchaseAction(fd).catch(() => undefined);
    expect(db.select().from(purchases).all()[0]?.refMedianCents).toBe(120_000);
  });

  it('ignora fingerprint e categoria ocultos quando o anuncio foi reclassificado', async () => {
    const db = state.db!;
    const oldFp = getOrCreateFingerprint(db, product);
    const newFp = getOrCreateFingerprint(db, otherProduct);
    const listing = upsertFromSource(db, input, {
      parserVersion: 'test', fingerprintId: oldFp.id, seenAt: new Date('2026-10-01T12:00:00Z'),
    });
    setFingerprint(db, listing.id, newFp.id, 'A');
    insertValuation(db, oldFp.id, valuation(oldFp.id, 120_000), []);
    insertValuation(db, newFp.id, valuation(newFp.id, 300_000), []);

    const fd = new FormData();
    fd.set('listingId', String(listing.id));
    fd.set('fingerprintId', String(oldFp.id)); // valor velho renderizado antes da reclassificação
    fd.set('label', 'iPhone 12 128GB');
    fd.set('category', 'celular'); // categoria velha do mesmo formulário
    fd.set('paid', '980,00');
    fd.set('boughtAt', '2026-10-01');

    await recordPurchaseAction(fd).catch(() => undefined);
    expect(db.select().from(purchases).all()[0]).toMatchObject({
      fingerprintId: newFp.id, category: 'notebook', refMedianCents: 300_000,
    });
  });
});
