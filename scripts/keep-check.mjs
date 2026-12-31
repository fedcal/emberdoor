#!/usr/bin/env node
/**
 * Run one check of the build and keep its result as a check-result.v1 (flow F04 of emberdoor-standards).
 *   node scripts/keep-check.mjs <id> --out <folder> [--report-only] [arguments of the check]
 * It writes <folder>/check-result-<id>.json. Exit: that of the check, 2 when it could not measure. With --report-only a result that
 * is not a pass is a warning, and the exit is 0; a record that cannot be written always fails.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkResultProblems, runCheck } from '../plugins/emberdoor-core/lib/checks.mjs';
import { loadSchema, validate } from '../plugins/emberdoor-core/lib/emberdoor.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHECKS = { tests: 'tests.mjs', 'secret-scan': 'secrets.mjs', 'npm-audit': 'dependencies.mjs', codeql: 'weak-code.mjs' };
const TIMEOUT_MS = 30 * 60_000;

async function main([id, flag, out, ...rest]) {
  if (!Object.hasOwn(CHECKS, id ?? '') || flag !== '--out' || !out) {
    console.error(`usage: keep-check.mjs <${Object.keys(CHECKS).join('|')}> --out <folder> [--report-only] [arguments]`);
    return 2;
  }
  const reportOnly = rest[0] === '--report-only';
  const result = await runCheck(
    { plugin: 'emberdoor', checkId: id, kind: 'script', target: `scripts/checks/${CHECKS[id]}`, args: reportOnly ? rest.slice(1) : rest },
    { pluginDir: ROOT, cwd: ROOT, timeoutMs: TIMEOUT_MS, producedBy: 'scripts/keep-check.mjs' },
  );
  const { schema, dir } = loadSchema('check-result.v1');
  const wrong = [...validate(schema, result, { schemaDir: dir }), ...checkResultProblems(result)];
  if (wrong.length) throw new Error(`the record is not a valid check-result.v1: ${wrong.join('; ')}`);
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, `check-result-${id}.json`), `${JSON.stringify(result, null, 2)}\n`);
  const said = `${id}: ${result.status}. ${result.evidence.find((e) => e.kind === 'stdout')?.excerpt.trim() ?? result.reasonDetail ?? ''}`;
  if (result.status === 'pass') { console.log(said); return 0; }
  console.log(`::${reportOnly ? 'warning' : 'error'}::${said}`);
  return reportOnly ? 0 : (result.exitCode ?? 2);
}

process.exitCode = await main(process.argv.slice(2));
