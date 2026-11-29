import type { MonitorParams, SearchMonitor } from '@brique/core/types';

export const HOST = 'https://www.olx.com.br';
export const MAX_PAGES = 6;
const DIACRITICS = new RegExp('[\\u0300-\\u036f]', 'g');
// Busca, ordenação e paginação são controladas pelo monitor; um extraQuery com
// estas chaves corromperia a URL (q errado, sf desligado, o duplicado).
const CONTROLLED = new Set(['q', 'sf', 'o']);

const slug = (s: string): string =>
  s.toLowerCase().normalize('NFD').replace(DIACRITICS, '').replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');

function locationPath(p: MonitorParams): string {
  if (p.city) return `/estado/${slug(p.city)}-e-regiao`;
  // Formato validado no scrape vivo: /estado-rj?q=...&sf=1 (não /estado/rj-e-regiao).
  if (p.uf) return `/estado-${slug(p.uf)}`;
  return '/brasil';
}

export function buildSearchUrl(monitor: SearchMonitor, page: number): string {
  const p = monitor.params;
  // sf=1 ordena por data — formato validado no scrape vivo de 2026-11-26.
  const q = new URLSearchParams({ q: monitor.query, sf: '1' });
  if (p.extraQuery) for (const [k, v] of new URLSearchParams(p.extraQuery)) {
    if (k && v && !CONTROLLED.has(k)) q.set(k, v);
  }
  if (p.minCents != null) q.set('f', mergeF(q.get('f'), `price_min_${Math.round(p.minCents / 100)}`));
  if (p.maxCents != null) q.set('f', mergeF(q.get('f'), `price_max_${Math.round(p.maxCents / 100)}`));
  const capped = Math.min(Math.max(page, 1), MAX_PAGES);
  return `${HOST}${locationPath(p)}?${q.toString()}&o=${capped}`;
}

function mergeF(existing: string | null, add: string): string {
  return existing ? `${existing}_${add}` : add;
}
