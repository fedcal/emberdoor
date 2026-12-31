// Phase 2 gate: no script of a business plugin ships a rate, a threshold or a deadline as a literal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkBusinessLiterals, literalsIn } from '../../../scripts/lib/business-literals.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

test('a rate, a threshold and a deadline are found however they are written', () => {
  for (const code of [
    'const VAT_RATE = 0.22;', 'const vatRate = 22;', "const reduced = '10%';", 'const RETENTION_YEARS = 10;', 'if (days > 30) late(row);', 'if (30 < row.overdueDays) late(row);',
    'const tax = net * 0.22;', "const filingDeadline = '2027-03-16';", "const rule = { due: '2027-06-30' };", 'const DEFAULTS = { grace: 5 };', 'const DEFAULTS = { maxCps: 20 };',
    'const DEFAULT_AGE = 90;', 'const CONTRAST = { normal: 4.5 };', 'const VAT_BY_CLASS = { standard: 22, reduced: 10 };', 'const NOTICE_BY_LEVEL = Object.freeze({ junior: 30 });', 'const limits = { threshold: 85_000 };', 'export const PAYMENT_LIMIT = 5_000;',
  ]) assert.equal(literalsIn(code).length, 1, code);
});

test('a technical bound, a unit, a comment, zero and one are not', () => {
  for (const code of [
    'const MAX_BYTES = 20_000_000;', 'const limits = { depth: 8 }; const rates = { n: count };', 'const MAX_ROWS = 200_000;', 'const DAY_MS = 86_400_000;', 'const HOUR_DECIMALS = 2;', 'const IN_A_YEAR = { month: 12, quarter: 4 };', 'if (percent <= 100) ok();',
    'if (rate < 0 || rate > 1) bad();', '// a rate = 22 is an example', '/* deadline = 30\n rate: 5 */', "const readOn = '2026-12-31';", 'const [rate] = row;', 'const TIMEOUT_MS = 5000;',
    'const MAX_WEEKS = 520; // not a business value: the longest forecast it can hold',
  ]) assert.deepEqual(literalsIn(code), [], code);
  assert.equal(literalsIn('const RATE = 22; // not a business value:').length, 1, 'the reason is required');
  assert.deepEqual(literalsIn('\n\nconst RATE = 22;').map((h) => h.line), [3]);
});

test('the validator reports the file and the line, reads scripts, libraries and hooks, and leaves other plugins alone', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-literals-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const put = (file, text) => { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), text); };
  put('plugins/emberdoor-tax/lib/deep/a.mjs', '\nconst VAT_RATE = 22;\n');
  put('plugins/emberdoor-sales/hooks/b.mjs', 'const ok = 1;\n');
  put('plugins/emberdoor-tax/test/c.mjs', 'const VAT_RATE = 22;\n');
  put('plugins/emberdoor-games/scripts/d.mjs', 'const DROP_RATE = 22;\n');
  const r = checkBusinessLiterals({ root });
  assert.equal(r.status, 'drift');
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0], /plugins\/emberdoor-tax\/lib\/deep\/a\.mjs:2: VAT_RATE = 22/);
  assert.equal(checkBusinessLiterals({ root: path.join(root, 'none') }).status, 'unmeasured');
});

test('this repository is clean, and the validator runs the rule', () => {
  assert.deepEqual(checkBusinessLiterals({ root: REPO }).errors, []);
  assert.match(fs.readFileSync(path.join(REPO, 'scripts', 'validate-assets.mjs'), 'utf8'), /checkBusinessLiterals\(\{ root: ROOT \}\)/);
});
