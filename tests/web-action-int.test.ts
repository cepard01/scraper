import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openDb, migrateDb } from '@brique/core/db/client-helpers';
import { seedSettings, DEFAULT_SETTINGS } from '@brique/core/db/seed-settings';
import type { Db } from '@brique/core/db/client';

const state = vi.hoisted(() => ({ db: null as Db | null }));
const nav = vi.hoisted(() => ({ redirects: [] as string[] }));
vi.mock('@brique/core/config', () => ({ loadConfig: () => ({ tz: 'America/Sao_Paulo' }) }));
vi.mock('../apps/web/src/db', () => ({ webDb: () => state.db! }));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('next/navigation', () => ({
  redirect: (path: string): never => {
    nav.redirects.push(path);
    throw new Error(`REDIRECT:${path}`);
  },
}));

import { recordPurchaseAction, updateMonitorAction } from '../apps/web/src/actions';

beforeEach(() => {
  state.db = openDb(':memory:').db;
  migrateDb(state.db);
  seedSettings(state.db, DEFAULT_SETTINGS);
  nav.redirects.length = 0;
});

describe('parse de inteiros nas actions', () => {
  it('id inválido em compra vira redirect com erro, não exceção crua', async () => {
    const fd = new FormData();
    fd.set('listingId', 'abc');
    fd.set('label', 'x');
    fd.set('category', 'outro');
    fd.set('paid', '10,00');
    fd.set('boughtAt', '2026-10-01');
    await expect(recordPurchaseAction(fd)).rejects.toThrow(/^REDIRECT:\//);
    expect(nav.redirects[0]).toMatch(/^\/deals\?error=/);
    expect(nav.redirects[0]).toMatch(/listingId/);
  });

  it('id inválido em update de monitor vira redirect com erro', async () => {
    const fd = new FormData();
    fd.set('id', 'abc');
    fd.set('label', 'm');
    fd.set('source', 'olx');
    fd.set('query', 'q');
    fd.set('category', '');
    fd.set('params', '{}');
    fd.set('intervalMinutes', '30');
    fd.set('active', 'true');
    await expect(updateMonitorAction(fd)).rejects.toThrow(/^REDIRECT:\/monitors\?error=/);
    expect(nav.redirects[0]).toMatch(/id/);
  });

  it('rejeita float e inteiro inseguro', async () => {
    for (const bad of ['1.5', '9007199254740992']) {
      nav.redirects.length = 0;
      const fd = new FormData();
      fd.set('id', bad);
      fd.set('label', 'm');
      fd.set('source', 'olx');
      fd.set('query', 'q');
      fd.set('category', '');
      fd.set('params', '{}');
      fd.set('intervalMinutes', '30');
      fd.set('active', 'true');
      await expect(updateMonitorAction(fd)).rejects.toThrow(/^REDIRECT:\/monitors\?error=/);
      expect(nav.redirects[0]).toMatch(/id/);
    }
  });
});
