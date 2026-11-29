import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { scanPaths, scanText } from '../scripts/check-secrets-lib';

// Os valores de teste são montados em duas metades para não dispararem a varredura
// sobre o próprio arquivo de teste.
const TOPIC = 'abcdef0123456789' + 'abcdef0123456789';
const KEY = 'abcdefghij' + 'klmnopqrst';
const HEX = '0123456789abcdef' + '0123456789abcdef';

describe('varredura de segredos no diff', () => {
  it('aponta arquivo e linha sem devolver o valor sensível', () => {
    const findings = scanText(`linha segura\nNTFY_TOPIC=${TOPIC}\n`, 'docs/exemplo.md');
    expect(findings).toEqual([{ file: 'docs/exemplo.md', line: 2, label: 'topico ntfy' }]);
    expect(JSON.stringify(findings)).not.toContain(TOPIC);
  });

  it('ignora placeholder vazio e texto de exemplo', () => {
    const findings = scanText('NTFY_TOPIC=\nOMNIROUTE_API_KEY=\nNTFY_TOPIC=<cole-aqui>\nexemplo OMNIROUTE_API_KEY=...\n', '.env.example');
    expect(findings).toEqual([]);
  });

  it('detecta chave, token e hex longo em arquivos do intervalo', () => {
    const dir = mkdtempSync('/tmp/opencode/brique-secrets-');
    try {
      const keyFile = join(dir, 'key.txt');
      const hexFile = join(dir, 'hex.txt');
      writeFileSync(keyFile, `OMNIROUTE_API_KEY=${KEY}\n`);
      writeFileSync(hexFile, `valor ${HEX} fim\n`);
      const findings = scanPaths([keyFile, hexFile, join(dir, 'ausente.txt')]);
      expect(findings).toEqual([
        { file: keyFile, line: 1, label: 'chave de api' },
        { file: hexFile, line: 1, label: 'hex de 32 caracteres' },
      ]);
      expect(JSON.stringify(findings)).not.toContain(KEY);
      expect(JSON.stringify(findings)).not.toContain(HEX);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
