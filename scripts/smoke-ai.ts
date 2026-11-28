import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadConfig, type Config } from '@brique/core/config';
import { openDb, migrateDb, seedSettings, DEFAULT_SETTINGS, loadSettings } from '@brique/core/db/client-helpers';
import type { TriageVerdict } from '@brique/core/ai-port';
import type { FetchLike } from '@brique/scrapers/http';
import type { AiClient } from '@brique/ai';
import { createWorkerAi } from '../packages/worker/src/ai';
import { createWorkerPosts } from '../packages/worker/src/posts';

export interface AiSmokeOutcome {
  verdict: TriageVerdict | null;
  calls: number;
  cacheHits: number;
  queued: number;
  paused: boolean;
  ok: boolean;
}

/** Gate manual: uma chamada real ao gateway do operador, sem imprimir segredos. */
export async function runAiSmoke(opts: {
  config: Config;
  title?: string;
  askingCents?: number;
  fetchImpl?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
  baseDelayMs?: number;
  log?: (line: string) => void;
}): Promise<AiSmokeOutcome> {
  // Banco descartável: o smoke é uma medição, não pode gravar cache, log ou
  // fila postergada no banco de produção do operador.
  const { db } = openDb(':memory:');
  migrateDb(db);
  seedSettings(db, DEFAULT_SETTINGS);
  const settings = loadSettings(db);
  // O smoke mede o mesmo transporte do worker: retry só em packages/ai. Usar
  // createHttpPost(maxAttempts: 2) aqui dobrava os POSTs e o número medido.
  const { postAi } = createWorkerPosts({
    timeoutMs: 20_000, fetchImpl: opts.fetchImpl, baseDelayMs: opts.baseDelayMs,
  });
  const { ai } = createWorkerAi({
    db, settings, post: postAi, omniRoute: opts.config.omniRoute,
    sleep: opts.sleep, baseDelayMs: opts.baseDelayMs,
  });
  const client = ai as AiClient;

  const title = opts.title ?? 'iPhone 12 128GB Desbloqueado';
  const askingCents = opts.askingCents ?? 250_000;
  const result = await client.triage([{
    listingId: 1, externalId: `smoke-${Date.now()}`, title, askingCents,
    description: 'anúncio usado apenas no smoke', city: null,
  }]);
  const verdict = result.get(1) ?? null;
  const out: AiSmokeOutcome = {
    verdict,
    calls: client.calls,
    cacheHits: client.cacheHits,
    queued: client.queued,
    paused: client.paused,
    ok: verdict?.verdict === 'pass' || verdict?.verdict === 'veto',
  };

  const log = opts.log ?? console.log;
  log(`título: ${title}`);
  log(`veredito: ${verdict?.verdict ?? 'sem-resposta'}`);
  if (verdict && verdict.reasons.length > 0) log(`motivos: ${verdict.reasons.join('; ')}`);
  log(`chamadas=${out.calls} cache-hits=${out.cacheHits} fila=${out.queued} pausado=${out.paused}`);
  return out;
}

export async function main(argv: string[] = process.argv): Promise<void> {
  try { process.loadEnvFile(); } catch { /* systemd já trouxe o ambiente */ }
  const cfg = loadConfig();
  if (cfg.omniRoute.apiKey === null) {
    console.error('OMNIROUTE_API_KEY ausente — smoke de IA não executado.');
    process.exitCode = 1;
    return;
  }

  const title = argv[2]?.trim() || 'iPhone 12 128GB Desbloqueado';
  const askingCents = Number(argv[3] ?? '250000');
  if (!Number.isInteger(askingCents) || askingCents <= 0) {
    console.error('preço inválido: use um valor inteiro em centavos.');
    process.exitCode = 1;
    return;
  }

  const out = await runAiSmoke({ config: cfg, title, askingCents });
  if (!out.ok) {
    console.error('sem opinião do gateway verifique orçamento, circuito e resposta JSON.');
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  void main();
}
