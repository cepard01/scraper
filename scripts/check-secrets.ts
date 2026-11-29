import { execFileSync } from 'node:child_process';
import { scanPaths } from './check-secrets-lib';

/** Uso: pnpm check:secrets <ref-base> (default: HEAD~1). */
const base = process.argv[2] ?? 'HEAD~1';

let files: string[] = [];
try {
  files = execFileSync('git', ['diff', '--name-only', `${base}..HEAD`], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).split('\n').filter(Boolean);
} catch {
  console.error('falha ao listar o diff; verifique o ref de base');
  process.exitCode = 1;
}

if (!process.exitCode) {
  const findings = scanPaths(files);
  if (findings.length === 0) {
    console.log(`nenhum padrao sensivel em ${files.length} arquivos`);
  } else {
    for (const finding of findings) {
      console.error(`padrao sensivel: ${finding.file}:${finding.line} (${finding.label})`);
    }
    process.exitCode = 1;
  }
}
