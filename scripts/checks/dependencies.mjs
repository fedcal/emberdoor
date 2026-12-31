/** `npm audit` on the lock file of each folder given, with nothing installed. Exit 0 clean, 1 a known weakness, 2 no answer. */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { auditVerdict } from '../lib/kept-checks.mjs';

const audit = (folder) => {
  const r = spawnSync('npm', ['audit', '--package-lock-only', '--json'], { cwd: path.resolve(folder), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 120_000 });
  try { return { folder, report: JSON.parse(r.stdout) }; } catch { return { folder, report: null }; }
};
const { code, text } = auditVerdict(process.argv.slice(2).map(audit));
console.log(text);
process.exitCode = code;
