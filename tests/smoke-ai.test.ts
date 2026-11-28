import { describe, expect, it } from 'vitest';
import type { Config } from '@brique/core/config';
import type { FetchLike } from '@brique/scrapers/http';
import { runAiSmoke } from '../scripts/smoke-ai';

const config: Config = {
  databaseUrl: 'sqlite://:memory:',
  sqlitePath: ':memory:',
  meliToken: null,
  meliUnit: 'MLB',
  omniRoute: { baseUrl: 'http://127.0.0.1:20128/v1', apiKey: 'chave-falsa-de-teste' },
  ntfy: { baseUrl: 'https://ntfy.sh', topic: null },
  webPort: 3000,
  tz: 'America/Sao_Paulo',
};

describe('runAiSmoke', () => {
  it('usa o mesmo teto de tentativas do worker: 5 POSTs, não 10', async () => {
    let fetches = 0;
    const fetchImpl: FetchLike = async () => { fetches++; return { status: 429, body: 'rate', json: () => ({}) }; };

    const out = await runAiSmoke({
      config, title: 'iPhone 12', askingCents: 250_000,
      fetchImpl, sleep: async () => {}, baseDelayMs: 0, log: () => {},
    });

    expect(fetches).toBe(5);
    expect(out.verdict).toMatchObject({ verdict: 'unavailable', reasons: ['ia-failed'] });
    expect(out.ok).toBe(false);
    expect(out.calls).toBe(0);
    expect(out.queued).toBe(1); // cota não gasta, item volta para a fila
  });

  it('conta as duas chamadas do reparo e não imprime a chave', async () => {
    const lines: string[] = [];
    const texts = ['lixo sem json', JSON.stringify({ verdicts: [{ listingId: 1, verdict: 'pass', reasons: ['ok'] }] })];
    let i = 0;
    const fetchImpl: FetchLike = async () => ({ status: 200, body: texts[Math.min(i++, 1)]!, json: () => ({}) });

    const out = await runAiSmoke({
      config, title: 'iPhone 12', askingCents: 250_000,
      fetchImpl, log: (line) => lines.push(line),
    });

    expect(out.verdict?.verdict).toBe('pass');
    expect(out.calls).toBe(2);
    expect(out.ok).toBe(true);
    expect(lines.join('\n')).not.toContain('chave-falsa-de-teste');
  });
});
