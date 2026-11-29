import { describe, expect, it } from 'vitest';
import { localDateAtNoon, localDateKey } from '../src/alerts';

describe('data de input em fuso local', () => {
  it('meio-dia local vira o instante UTC correto em fuso positivo', () => {
    const tz = 'Pacific/Kiritimati';
    const at = localDateAtNoon('2026-10-01', tz);
    expect(at.toISOString()).toBe('2026-09-30T22:00:00.000Z');
    expect(localDateKey(at, tz)).toBe('2026-10-01');
  });

  it('meio-dia local vira o instante UTC correto em fuso negativo', () => {
    const tz = 'America/Sao_Paulo';
    const at = localDateAtNoon('2026-10-01', tz);
    expect(at.toISOString()).toBe('2026-10-01T15:00:00.000Z');
    expect(localDateKey(at, tz)).toBe('2026-10-01');
  });

  it('rejeita dia inexistente em vez de normalizar', () => {
    expect(() => localDateAtNoon('2026-02-30', 'UTC')).toThrow(/2026-02-30/);
  });
});
