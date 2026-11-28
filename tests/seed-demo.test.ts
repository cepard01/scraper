import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// O README manda `cp .env.example .env` e `pnpm seed:demo`; o script precisa
// ler esse arquivo como os outros entrypoints, sem exigir export manual.
const runSeedDemo = (): { status: number | null; stdout: string; stderr: string } => {
  const dir = mkdtempSync('/tmp/opencode/brique-seed-demo-');
  try {
    writeFileSync(join(dir, '.env'), `DATABASE_URL=sqlite://${join(dir, 'demo.db')}\n`);
    // migrateDb usa ./drizzle em relação ao cwd; o runtime real roda na raiz.
    symlinkSync(resolve(process.cwd(), 'drizzle'), join(dir, 'drizzle'), 'dir');
    const env = { ...process.env };
    delete env.DATABASE_URL;
    env.NODE_PATH = resolve(process.cwd(), 'node_modules');
    const r = spawnSync(resolve(process.cwd(), 'node_modules/.bin/tsx'), [resolve(process.cwd(), 'scripts/seed-demo.ts')], {
      cwd: dir, env, encoding: 'utf8',
    });
    return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

describe('seed:demo', () => {
  it('funciona com somente o .env do README, sem DATABASE_URL exportado', () => {
    const out = runSeedDemo();
    expect(out.stderr).not.toContain('ConfigError');
    expect(out.status).toBe(0);
    expect(out.stdout).toContain('seed ok:');
  });
});
