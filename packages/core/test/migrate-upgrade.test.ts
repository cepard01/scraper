import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { migrateDb, openDb } from '../src/db/client';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const sourceFolder = join(repoRoot, 'drizzle');

describe('migrações incrementais', () => {
  it('aplica 0006/0007 sobre um banco já em 0005 sem perder linhas antigas', () => {
    const dir = mkdtempSync('/tmp/opencode/brique-migrate-');
    const oldFolder = join(dir, 'drizzle-0005');
    let close: (() => void) | null = null;
    try {
      cpSync(sourceFolder, oldFolder, { recursive: true });
      rmSync(join(oldFolder, '0006_famous_crystal.sql'));
      rmSync(join(oldFolder, '0007_ai_deferred.sql'));
      const journalPath = join(oldFolder, 'meta/_journal.json');
      const journal = JSON.parse(readFileSync(journalPath, 'utf8')) as { entries: Array<{ idx: number }> };
      journal.entries = journal.entries.filter((entry) => entry.idx <= 5);
      writeFileSync(journalPath, JSON.stringify(journal));

      const handle = openDb(join(dir, 'upgrade.db'));
      close = () => handle.sqlite.close();
      migrateDb(handle.db, oldFolder);
      handle.db.run(`insert into search_monitor (label, source, query, interval_minutes, active, created_at, updated_at)
                     values ('antigo', 'olx', 'iphone', 30, 1, 1, 1)`);

      migrateDb(handle.db, sourceFolder);

      const tables = handle.db.all<{ name: string }>(
        "select name from sqlite_master where type = 'table' and name in ('ai_cache', 'ai_call_log', 'ai_deferred') order by name",
      ).map((row) => row.name);
      expect(tables).toEqual(['ai_cache', 'ai_call_log', 'ai_deferred']);

      const columns = new Set(handle.db.all<{ name: string }>(
        "select name from pragma_table_info('deal_alert') union all select name from pragma_table_info('run')",
      ).map((row) => row.name));
      expect(columns.has('flags')).toBe(true);
      expect(columns.has('ai_cache_hits')).toBe(true);
      expect(handle.db.get<{ label: string }>('select label from search_monitor where id = 1'))
        .toMatchObject({ label: 'antigo' });
    } finally {
      close?.();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
