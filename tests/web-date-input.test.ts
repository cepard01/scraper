import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openDb, migrateDb } from '@brique/core/db/client-helpers';
import { upsertFromSource } from '@brique/core/db/repo/listings';
import { purchases } from '@brique/core/db/schema';
import { localDateKey } from '@brique/core/alerts';
import type { Db } from '@brique/core/db/client';
import type { ListingInput } from '@brique/core/types';

const state = vi.hoisted(() => ({ db: null as Db | null, tz: 'Pacific/Kiritimati' }));
const TZ = state.tz;
vi.mock('@brique/core/config', () => ({ loadConfig: () => ({ tz: state.tz }) }));
vi.mock('../apps/web/src/db', () => ({ webDb: () => state.db! }));

import { recordPurchaseAction } from '../apps/web/src/actions';

const input: ListingInput = {
  source: 'olx', externalId: 'date-1', url: 'https://olx/a/date-1', title: 'Data local',
  description: '', askingCents: 100_000, askingRaw: 'R$ 1.000,00', city: 'Curitiba', uf: 'PR',
  imageUrls: [], sellerRef: null, publishedAt: null,
};

beforeEach(() => {
  state.db = openDb(':memory:').db;
  migrateDb(state.db);
  upsertFromSource(state.db, input, {
    parserVersion: 'test', fingerprintId: null, seenAt: new Date('2026-10-01T12:00:00Z'),
  });
});

const form = (boughtAt: string): FormData => {
  const fd = new FormData();
  fd.set('listingId', '1');
  fd.set('label', 'Data local');
  fd.set('category', 'outro');
  fd.set('paid', '900,00');
  fd.set('boughtAt', boughtAt);
  return fd;
};

describe('datas do painel', () => {
  it('grava a data digitada como meio-dia local da TZ_DISPLAY', async () => {
    await recordPurchaseAction(form('2026-10-01')).catch(() => undefined);
    const saved = state.db!.select().from(purchases).all()[0]!;
    expect(localDateKey(saved.boughtAt, TZ)).toBe('2026-10-01');
    expect(saved.boughtAt.toISOString()).toBe('2026-09-30T22:00:00.000Z');
  });

  it('rejeita dia inexistente sem gravar compra', async () => {
    await recordPurchaseAction(form('2026-02-30')).catch(() => undefined);
    expect(state.db!.select().from(purchases).all()).toHaveLength(0);
  });
});
