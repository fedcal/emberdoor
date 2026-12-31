// The second review of 2026-12-31: N3.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

function macro(body) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'support-s-'));
  for (const [rel, text] of Object.entries({ 'policy/r.md': 'version: 3\n', 'macros/m.md': body })) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text);
  }
  return spawnSync(process.execPath, [fileURLToPath(new URL('../scripts/check-policy-refs.mjs', import.meta.url)), '--path', 'macros', '--root', dir], { encoding: 'utf8', timeout: 20000 });
}
const is = (body, code) => { const r = macro(body); assert.equal(r.status, code, `${body}\n${r.stdout}${r.stderr}`); };

test('N3: a return period in the next sentence is seen, a search that returns results is not', () => {
  is('Returns are accepted for unused items. They must reach us within 30 days.', 1);
  is('We accept returns. Send the item back within 30 days.', 1);
  is('## Returns\n\nAllowed within 14 days.', 1);
  is('The search returns results from the last 30 days.', 0);
});

test('N3: a reference in the front matter covers the whole article', () => {
  is('---\ntitle: Refunds\npolicy: policy/r.md@3\n---\n\nRefund within 14 days.\n\n## Price\n\nIt costs EUR 12.', 0);
  is('---\ntitle: Refunds\npolicy: policy/r.md@2\n---\n\nRefund within 14 days.', 1);
});

test('third look: what you may return, and "il reso", make the next period a term', () => {
  is('You may return any unused item. It must reach us within 30 days.', 1);
  is('Il reso è gratuito. Hai 30 giorni di tempo.', 1);
  is('The function may return null. The cache is kept for 7 days.', 0);
});
