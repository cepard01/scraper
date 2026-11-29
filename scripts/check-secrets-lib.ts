import { existsSync, readFileSync, statSync } from 'node:fs';

export interface SecretFinding {
  file: string;
  line: number;
  label: string;
}

const ASSIGNMENT = /\b(OMNIROUTE_API_KEY|MELI_ACCESS_TOKEN|NTFY_TOPIC)\s*=\s*([^\s#]+)/g;
const HEX32 = /\b[a-f0-9]{32}\b/i;
const BINARY = /\.(png|jpe?g|gif|webp|ico|pdf|woff2?|ttf|mp4|zip|gz|db|sqlite3?)$/i;

function isPlaceholder(value: string): boolean {
  const raw = value.replace(/^['"]|['"]$/g, '');
  if (raw.length < 8) return true;
  if (/^(<|\$|\[|\.\.\.)/.test(raw)) return true;
  if (/[<>]|\.\.\./.test(raw)) return true;
  return /exempl|placeholder|dummy|fake|your[_-]?/i.test(raw);
}

/** Reporta apenas arquivo, linha e classe do segredo — nunca o valor encontrado. */
export function scanText(text: string, file: string): SecretFinding[] {
  const findings: SecretFinding[] = [];
  text.split(/\r?\n/).forEach((line, index) => {
    let assigned = false;
    for (const match of line.matchAll(ASSIGNMENT)) {
      const value = match[2] ?? '';
      if (isPlaceholder(value)) continue;
      assigned = true;
      findings.push({
        file,
        line: index + 1,
        label: match[1] === 'NTFY_TOPIC' ? 'topico ntfy' : 'chave de api',
      });
    }
    // Um tópico de 32 hex é reportado pela atribuição; não repetir o mesmo valor.
    if (!assigned && HEX32.test(line)) findings.push({ file, line: index + 1, label: 'hex de 32 caracteres' });
  });
  return findings;
}

export function scanPaths(paths: readonly string[]): SecretFinding[] {
  const findings: SecretFinding[] = [];
  for (const path of paths) {
    if (!existsSync(path) || BINARY.test(path) || !statSync(path).isFile()) continue;
    findings.push(...scanText(readFileSync(path, 'utf8'), path));
  }
  return findings;
}
