import { beforeEach, describe, expect, it, vi } from 'vitest';
import { migrateDb, openDb } from '@brique/core/db/client-helpers';
import { DEFAULT_SETTINGS, seedSettings } from '@brique/core/db/client-helpers';
import { actions as coreActions } from '@brique/core/repo/actions';
import { upsertFromSource } from '@brique/core/db/repo/listings';
import { purchases, sales } from '@brique/core/db/schema';
import type { Db } from '@brique/core/db/client';
import type { ListingInput } from '@brique/core/types';

const state = vi.hoisted(() => ({ db: null as Db | null }));
vi.mock('@brique/core/config', () => ({ loadConfig: () => ({ tz: 'America/Sao_Paulo' }) }));
vi.mock('../apps/web/src/db', () => ({ webDb: () => state.db! }));

import { recordPurchaseAction, recordSaleAction } from '../apps/web/src/actions';

const input: ListingInput = {
  source: 'olx', externalId: 'limite-1', url: 'https://olx/a/limite-1', title: 'Item com limite',
  description: '', askingCents: 90_000, askingRaw: 'R$ 900,00', city: 'Curitiba', uf: 'PR',
  imageUrls: [], sellerRef: null, publishedAt: null,
};

beforeEach(() => {
  state.db = openDb(':memory:').db;
  migrateDb(state.db);
  seedSettings(state.db, { ...DEFAULT_SETTINGS, maxPriceCents: 100_000 });
});

describe('limite de preço no painel', () => {
  it('recusa compra acima de maxPriceCents como o CLI recusa', async () => {
    const db = state.db!;
    const listing = upsertFromSource(db, input, {
      parserVersion: 'test', fingerprintId: null, seenAt: new Date('2026-10-01T12:00:00Z'),
    });
    const fd = new FormData();
    fd.set('listingId', String(listing.id));
    fd.set('label', 'Item com limite');
    fd.set('category', 'outro');
    fd.set('paid', '1.500,00');
    fd.set('boughtAt', '2026-10-01');

    await recordPurchaseAction(fd).catch(() => undefined);
    expect(db.select().from(purchases).all()).toHaveLength(0);
  });

  it('recusa venda acima de maxPriceCents como o CLI recusa', async () => {
    const db = state.db!;
    expect(coreActions.recordPurchase(db, {
      label: 'Item com limite', category: 'outro', paidCents: 90_000,
      boughtAt: new Date('2026-10-01T12:00:00Z'),
    }).ok).toBe(true);
    const fd = new FormData();
    fd.set('purchaseId', '1');
    fd.set('sold', '1.500,00');
    fd.set('platform', 'meli');
    fd.set('soldAt', '2026-10-10');

    await recordSaleAction(fd).catch(() => undefined);
    expect(db.select().from(sales).all()).toHaveLength(0);
  });
});
