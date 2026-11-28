import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openDb, migrateDb, DEFAULT_SETTINGS } from '@brique/core/db/client-helpers';
import { searchMonitors } from '@brique/core/db/schema';
import { seedSettings } from '@brique/core/db/seed-settings';
import type { Db } from '@brique/core/db/client';

const state = vi.hoisted(() => ({ db: null as Db | null }));
vi.mock('../apps/web/src/db', () => ({ webDb: () => state.db! }));

import { createMonitorAction } from '../apps/web/src/actions';

const form = (source: string): FormData => {
  const fd = new FormData();
  fd.set('label', `monitor-${source}`);
  fd.set('source', source);
  fd.set('query', 'iphone 12');
  fd.set('category', 'celular');
  fd.set('intervalMinutes', '30');
  fd.set('params', '{}');
  return fd;
};

beforeEach(() => {
  state.db = openDb(':memory:').db;
  migrateDb(state.db);
  seedSettings(state.db, DEFAULT_SETTINGS);
});

describe('createMonitorAction', () => {
  it('rejeita fonte que o worker nunca executa', async () => {
    for (const source of ['enjoei', 'facebook']) {
      await createMonitorAction(form(source)).catch(() => undefined);
    }
    expect(state.db!.select().from(searchMonitors).all()).toHaveLength(0);
  });

  it('aceita somente olx e meli', async () => {
    await createMonitorAction(form('olx')).catch(() => undefined);
    await createMonitorAction(form('meli')).catch(() => undefined);
    expect(state.db!.select().from(searchMonitors).all().map((m) => m.source)).toEqual(['olx', 'meli']);
  });
});
