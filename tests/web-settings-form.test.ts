import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '@brique/core/db/client-helpers';
import { parseSettingsForm, pctField } from '../apps/web/src/settings-form';

const form = (): FormData => {
  const fd = new FormData();
  const values: Record<string, string> = {
    delta: '85', deltaMode: 'fixed', floorMarginPct: '35', floorMarginCents: '6000',
    metaPerDayCents: '4000', metaDays: '14', metaStaleDays: '30', maxPriceCents: '200000000',
    digestHourLocal: '9', taxPct: '0', weight_profit: '0.45', weight_liquidity: '0.25',
    weight_confidence: '0.15', weight_freshness: '0.15',
    fee_meli: '16', fee_olx: '0', fee_pagofio: '5',
  };
  for (const [k, v] of Object.entries(values)) fd.set(k, v);
  return fd;
};

describe('formulário de Ajustes', () => {
  it('mostra frações como porcentagem e converte a entrada de volta', () => {
    expect(pctField(DEFAULT_SETTINGS.platformFeePct.meli!)).toBe(16);
    expect(pctField(DEFAULT_SETTINGS.delta)).toBe(85);

    const patch = parseSettingsForm(form());
    expect(patch.delta).toBe(0.85);
    expect(patch.floorMarginPct).toBe(0.35);
    expect(patch.platformFeePct).toMatchObject({ meli: 0.16, olx: 0, pagofio: 0.05 });
  });

  it('rejeita porcentagem impossível digitada no campo rotulado como %', () => {
    const fd = form();
    fd.set('fee_meli', '160');
    expect(() => parseSettingsForm(fd)).toThrow(/fee_meli/);

    const neg = form();
    neg.set('taxPct', '-1');
    expect(() => parseSettingsForm(neg)).toThrow(/taxPct/);
  });
});
