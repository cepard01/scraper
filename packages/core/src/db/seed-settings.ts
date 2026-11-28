import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { settings } from './schema';
import type { Db } from './client';
import type { AiTask, Category, Settings } from '../types';

const categoryRecord = <T extends z.ZodTypeAny>(value: T) =>
  z.object({
    celular: value, notebook: value, console: value,
    bicicleta: value, autopeca: value, outro: value,
  }).strict() as unknown as z.ZodType<Record<Category, z.infer<T>>>;

const cents = z.number().int().nonnegative();
const pct = z.number().min(0);
const aiTasks = z.object({
  'triage.batch': z.number().int().nonnegative(),
  'normalize.product': z.number().int().nonnegative(),
  'audit.vision': z.number().int().nonnegative(),
  'negotiate.chat': z.number().int().nonnegative(),
}).strict() as unknown as z.ZodType<Record<AiTask, number>>;

// A tabela setting também guarda chaves namespaced de dedupe de health. Só as
// chaves conhecidas entram em Settings: um `health.*` ali não é config e não
// pode contaminar o objeto que alimenta valuation/gate/alerta.
export const SettingsSchema = z.object({
  delta: pct,
  deltaMode: z.enum(['fixed', 'measured']),
  floorMarginPct: pct,
  floorMarginCents: cents,
  metaPerDayCents: cents,
  metaDays: z.number().int().positive(),
  metaStaleDays: z.number().int().positive(),
  weights: z.object({ profit: pct, liquidity: pct, confidence: pct, freshness: pct }).strict(),
  platformFeePct: z.record(z.string(), pct),
  taxPct: pct,
  shippingInDefaultCents: categoryRecord(cents),
  shippingOutDefaultCents: categoryRecord(cents),
  repairDefaultCents: categoryRecord(cents),
  liquidityDefaults: categoryRecord(z.number().positive()),
  maxPriceCents: cents,
  digestHourLocal: z.number().int().min(0).max(23),
  lastDigestAt: z.coerce.date().nullable(),
  aiDailyLimits: aiTasks,
  aiPaused: z.boolean(),
}).strict() satisfies z.ZodType<Settings>;

export class SettingsError extends Error {
  override readonly name = 'SettingsError';
}

export const DEFAULT_SETTINGS: Settings = {
  delta: 0.85,
  deltaMode: 'fixed',
  floorMarginPct: 0.35,
  floorMarginCents: 6000,
  metaPerDayCents: 4000,
  metaDays: 14,
  metaStaleDays: 30,
  weights: { profit: 0.45, liquidity: 0.25, confidence: 0.15, freshness: 0.15 },
  platformFeePct: { meli: 0.16, olx: 0, pagofio: 0.05 },
  taxPct: 0,
  shippingInDefaultCents: { celular: 0, notebook: 0, console: 0, bicicleta: 3000, autopeca: 4000, outro: 0 },
  shippingOutDefaultCents: { celular: 2500, notebook: 3500, console: 3000, bicicleta: 6000, autopeca: 4500, outro: 3000 },
  repairDefaultCents: { celular: 2000, notebook: 3000, console: 1500, bicicleta: 5000, autopeca: 2000, outro: 1000 },
  liquidityDefaults: { celular: 10, notebook: 18, console: 12, bicicleta: 25, autopeca: 40, outro: 30 },
  maxPriceCents: 200_000_000,
  digestHourLocal: 9,
  lastDigestAt: null,
  aiDailyLimits: { 'triage.batch': 200, 'normalize.product': 100, 'audit.vision': 40, 'negotiate.chat': 0 },
  aiPaused: false,
};

const KNOWN_KEYS = new Set(Object.keys(DEFAULT_SETTINGS));

export function settingsToRows(s: Settings): { key: string; value: string }[] {
  return Object.entries(s).map(([key, value]) => ({ key, value: JSON.stringify(value) }));
}

export function seedSettings(db: Db, s: Settings): void {
  const now = new Date();
  for (const { key, value } of settingsToRows(s)) {
    db.run(sql`insert into setting (key, value, updated_at) values (${key}, ${value}, ${now.getTime()})
              on conflict(key) do nothing`);
  }
}

function parse(value: unknown): Settings {
  const result = SettingsSchema.safeParse(value);
  if (!result.success) {
    const paths = result.error.issues.map((i) => i.path.join('.') || 'raiz').join(', ');
    throw new SettingsError(`settings inválidos: ${paths}`);
  }
  return result.data;
}

export function loadSettings(db: Db): Settings {
  const rows = db.select({ key: settings.key, value: settings.value }).from(settings).all();
  const found: Record<string, unknown> = {};
  for (const r of rows) {
    if (!KNOWN_KEYS.has(r.key)) continue;
    try { found[r.key] = JSON.parse(r.value); } catch { found[r.key] = r.value; }
  }
  return parse({ ...DEFAULT_SETTINGS, ...found });
}

// SettingsSchema aceita 0+ para não invalidar valor legado já gravado; a
// escrita, porém, nunca pode transformar "16" (16%) numa taxa de 1600%.
function assertPatchPct(patch: Partial<Settings>): void {
  const bounded = (key: string, value: number | undefined): void => {
    if (value !== undefined && (value < 0 || value > 1)) {
      throw new SettingsError(`${key} deve estar entre 0 e 1 (fração; 16% = 0.16)`);
    }
  };
  bounded('delta', patch.delta);
  bounded('floorMarginPct', patch.floorMarginPct);
  bounded('taxPct', patch.taxPct);
  for (const [key, value] of Object.entries(patch.weights ?? {})) bounded(`weights.${key}`, value);
  for (const [key, value] of Object.entries(patch.platformFeePct ?? {})) bounded(`platformFeePct.${key}`, value);
}

/**
 * Atualiza um subconjunto de settings, preservando o resto e validando o resultado.
 * Só as chaves presentes no patch são gravadas: o worker escreve aiPaused e
 * lastDigestAt no mesmo SQLite, e reescrever tudo aqui faria um save do painel
 * reverter pausa por orçamento/circuito e reenviar o digest.
 */
export function setSettings(db: Db, patch: Partial<Settings>): Settings {
  assertPatchPct(patch);
  const next = parse({ ...loadSettings(db), ...patch });
  const now = new Date();
  for (const key of Object.keys(patch) as Array<keyof Settings>) {
    const value = JSON.stringify(next[key]);
    db.run(sql`insert into setting (key, value, updated_at) values (${key}, ${value}, ${now.getTime()})
              on conflict(key) do update set value = excluded.value, updated_at = excluded.updated_at`);
  }
  return next;
}

/** Espelho atômico do estado do orçamento/circuito: não sobrescreve outras chaves. */
export function setAiPaused(db: Db, paused: boolean): void {
  const now = new Date();
  db.run(sql`insert into setting (key, value, updated_at) values ('aiPaused', ${JSON.stringify(paused)}, ${now.getTime()})
              on conflict(key) do update set value = excluded.value, updated_at = excluded.updated_at`);
}
