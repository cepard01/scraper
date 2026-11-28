// Filtros puros de idioma do monitor. Nenhuma função aqui toca banco, rede ou
// relógio: o pipeline decide o que fazer com o veredito (contar em run.rejected
// e nunca converter em alerta).

import { stripSymbols, wordRe } from './text';

export function normalizeTitle(text: string): string {
  // O watch é escrito à mão e o título vem do marketplace: "iPhone-15" e
  // "iphone 15" precisam casar. Limpar símbolos antes de wordRe mantém os
  // limites de palavra (ps5 ainda não casa com ps500).
  return stripSymbols(text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
}

export function passesRequireWords(title: string, words: readonly string[] | undefined): boolean {
  if (!words || words.length === 0) return true;
  const normalized = normalizeTitle(title);
  return words.some((word) => {
    const needle = normalizeTitle(word);
    return needle.length > 0 && wordRe(needle).test(normalized);
  });
}

export type RequireWordsVerdict = { ok: true } | { ok: false; reason: 'require-words' };

export function requireWordsVerdict(title: string, words: readonly string[] | undefined): RequireWordsVerdict {
  return passesRequireWords(title, words) ? { ok: true } : { ok: false, reason: 'require-words' };
}
