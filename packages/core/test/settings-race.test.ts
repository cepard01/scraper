import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { openDb, migrateDb } from '../src/db/client';
import { DEFAULT_SETTINGS, seedSettings, setSettings, setAiPaused, loadSettings } from '../src/db/seed-settings';

describe('setSettings', () => {
  it('não apaga aiPaused/lastDigestAt escritos pelo worker durante o save do painel', () => {
    const dir = mkdtempSync('/tmp/opencode/brique-settings-race-');
    const path = join(dir, 'settings.db');
    const web = openDb(path);
    const worker = openDb(path);
    try {
      migrateDb(web.db);
      seedSettings(web.db, DEFAULT_SETTINGS);
      const at = new Date('2026-11-28T10:00:00Z');
      const originalRun = web.db.run.bind(web.db);
      let interleave = false;
      web.db.run = ((...args: unknown[]) => {
        if (!interleave) {
          interleave = true;
          setAiPaused(worker.db, true);
          setSettings(worker.db, { lastDigestAt: at });
        }
        return originalRun(...(args as Parameters<typeof originalRun>));
      }) as typeof web.db.run;

      setSettings(web.db, { delta: 0.5 });

      const saved = loadSettings(worker.db);
      expect(saved.delta).toBe(0.5);
      expect(saved.aiPaused).toBe(true);
      expect(saved.lastDigestAt).toEqual(at);
    } finally {
      web.sqlite.close();
      worker.sqlite.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
