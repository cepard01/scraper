import type { Settings } from '@brique/core/types';

export const formNumber = (fd: FormData, key: string): number => {
  const raw = String(fd.get(key) ?? '').trim();
  const value = Number(raw);
  if (raw === '' || !Number.isFinite(value)) throw new Error(`${key} deve ser número (recebeu ${raw || 'vazio'})`);
  return value;
};

// O formulário mostra porcentagem (85), o core guarda fração (0.85).
export const pctField = (fraction: number): number => Math.round(fraction * 10_000) / 100;

const formPct = (fd: FormData, key: string): number => {
  const value = formNumber(fd, key);
  if (value < 0 || value > 100) throw new Error(`${key} deve estar entre 0 e 100 (%)`);
  return value / 100;
};

// Campos ausentes não são sobrescritos: o formulário mexe só no que mostra.
// Os defaults de categoria e os segredos de .env ficam fora deste patch.
export function parseSettingsForm(fd: FormData): Partial<Settings> {
  const text = (key: string) => String(fd.get(key) ?? '').trim();
  return {
    delta: formPct(fd, 'delta'),
    deltaMode: text('deltaMode') as Settings['deltaMode'],
    floorMarginPct: formPct(fd, 'floorMarginPct'),
    floorMarginCents: formNumber(fd, 'floorMarginCents'),
    metaPerDayCents: formNumber(fd, 'metaPerDayCents'),
    metaDays: formNumber(fd, 'metaDays'),
    metaStaleDays: formNumber(fd, 'metaStaleDays'),
    maxPriceCents: formNumber(fd, 'maxPriceCents'),
    digestHourLocal: formNumber(fd, 'digestHourLocal'),
    taxPct: formPct(fd, 'taxPct'),
    weights: {
      profit: formNumber(fd, 'weight_profit'),
      liquidity: formNumber(fd, 'weight_liquidity'),
      confidence: formNumber(fd, 'weight_confidence'),
      freshness: formNumber(fd, 'weight_freshness'),
    },
    platformFeePct: {
      meli: formPct(fd, 'fee_meli'),
      olx: formPct(fd, 'fee_olx'),
      pagofio: formPct(fd, 'fee_pagofio'),
    },
  };
}
