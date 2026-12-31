/** bill-breakdown, run as a person runs it on an export they downloaded. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'bill-')));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
const SCRIPT = fileURLToPath(new URL('../scripts/bill-breakdown.mjs', import.meta.url));
const COLUMNS = ['--cost', 'Cost', '--by', 'Service', '--owner', 'Team', '--currency', 'Currency'];
function bill(csv, args = COLUMNS) {
  fs.writeFileSync(path.join(dir, 'bill.csv'), csv);
  const r = spawnSync(process.execPath, [SCRIPT, 'bill.csv', ...args], { cwd: dir, encoding: 'utf8', timeout: 60_000 });
  return { code: r.status, text: `${r.stdout}${r.stderr}` };
}
const HEAD = 'Service,Cost,Team,Currency\n';
const FULL = `${HEAD}Database,60.00,shop,EUR\nCompute,30.00,shop,EUR\nCompute,10.00,search,EUR\nCompute,-5.00,,EUR\n`;

test('every charge has an owner: 0, with the shares and the credits apart', () => {
  const r = bill(FULL);
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /charges 100\.00 EUR in 2 group\(s\); credits -5\.00 EUR/);
  assert.match(r.text, /60\.00 EUR {2}60\.0% {2}Database[\s\S]*40\.00 EUR {2}40\.0% {2}Compute/);
});

test('charges with no owner: 1, with how much', () => {
  const r = bill(`${FULL}Storage,25.00, ,EUR\n`);
  assert.deepEqual([r.code, /25\.00 EUR, 20\.0% of the charges, has no Team \(1 rows\)/.test(r.text)], [1, true], r.text);
});

test('an export written the Italian way is read as it is written', () => {
  const r = bill('Service;Cost;Team;Currency\nDatabase;1.234,50;shop;EUR\n');
  assert.deepEqual([r.code, /charges 1234\.50 EUR/.test(r.text)], [0, true], r.text);
});

test('no owner column, two currencies, an amount read two ways, no charge, a wrong column: 2', () => {
  const none = bill(FULL, COLUMNS.slice(0, 4));
  assert.deepEqual([none.code, /60\.0%/.test(none.text), /belongs to nobody/.test(none.text)], [2, true, true], 'the shares are still said');
  for (const row of ['Storage,1.00,shop,USD', 'Storage,1.00,shop,', 'Storage,12.000,shop,EUR', 'Storage,free,shop,EUR']) {
    const r = bill(`${FULL}${row}\n`);
    assert.equal(r.code, 2, row);
    assert.doesNotMatch(r.text, /charges/, row);
  }
  assert.equal(bill(`${HEAD}Compute,-5.00,shop,EUR\n`).code, 2);
  assert.equal(bill(FULL, ['--cost', 'Price', '--by', 'Service']).code, 2);
  assert.equal(bill(FULL, ['--cost', 'Cost']).code, 2);
});
