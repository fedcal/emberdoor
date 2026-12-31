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

test('thousands with a comma before the point, and the powers of ten that an export writes, are read', () => {
  const us = bill(`${HEAD}Database,"1,234.56",shop,USD\nCompute,"-1,000.00",shop,USD\n`);
  assert.deepEqual([us.code, /charges 1234\.56 USD[\s\S]*credits -1000\.00 USD/.test(us.text)], [0, true], us.text);
  const small = bill(`${HEAD}Database,20,shop,USD\nRequests,1.2E-2,shop,USD\nRequests,5e-3,shop,USD\n`);
  assert.deepEqual([small.code, /charges 20\.02 USD/.test(small.text)], [0, true], small.text);
  assert.equal(bill(`${HEAD}Database,"1,234",shop,USD\n`).code, 2, 'this one can be read two ways');
});

test('three decimals are read when another amount of the column shows what the point is', () => {
  const r = bill(`${HEAD}Database,1.234,shop,USD\nRequests,0.0000120,shop,USD\n`);
  assert.deepEqual([r.code, /charges 1\.23 USD/.test(r.text)], [0, true], r.text);
});

test('a word that stands for nobody is no owner', () => {
  for (const nobody of ['NULL', 'null', 'None', 'n/a', '-', 'untagged', '(not set)', '{}', '[]']) {
    const r = bill(`${FULL}Storage,25.00,${nobody},EUR\n`);
    assert.deepEqual([r.code, /25\.00 EUR, 20\.0% of the charges, has no Team \(1 rows\)/.test(r.text)], [1, true], `${nobody}: ${r.text}`);
  }
});

test('two currencies are never added: a total, the shares and what has no owner for each', () => {
  const r = bill(`${FULL}Storage,20.10,shop,USD\nStorage,9.90,NULL,USD\n`);
  assert.equal(r.code, 1, r.text);
  assert.match(r.text, /charges 100\.00 EUR in 2 group\(s\)[\s\S]*charges 30\.00 USD in 1 group\(s\)/);
  assert.match(r.text, /9\.90 USD, 33\.0% of the charges, has no Team/);
  assert.doesNotMatch(r.text, /130\.00/);
  assert.equal(bill(`${FULL}Storage,20.10,shop,USD\n`).code, 0);
});

test('with no word about the currency nothing is added: 2, and the column that looks like it is named', () => {
  const r = bill(`${FULL}Storage,20.10,shop,USD\n`, COLUMNS.slice(0, 6));
  assert.deepEqual([r.code, /charges/.test(r.text), /--currency[\s\S]*Currency/.test(r.text)], [2, false, true], r.text);
  const alone = bill('Service,Cost,Team\nDatabase,60.00,shop\n', [...COLUMNS.slice(0, 6), '--all-in', 'EUR']);
  assert.deepEqual([alone.code, /charges 60\.00 EUR/.test(alone.text)], [0, true], alone.text);
  assert.equal(bill(FULL, [...COLUMNS, '--all-in', 'EUR']).code, 2, 'one or the other');
});

test('no owner column, a row with no currency, an amount read two ways, no charge, a wrong column: 2', () => {
  const none = bill(FULL, ['--cost', 'Cost', '--by', 'Service', '--currency', 'Currency']);
  assert.deepEqual([none.code, /60\.0%/.test(none.text), /belongs to nobody/.test(none.text)], [2, true, true], 'the shares are still said');
  const blank = bill(`${FULL}Storage,1.00,shop,\n`);
  assert.deepEqual([blank.code, /charges 100\.00 EUR/.test(blank.text), /1 row\(s\) with no currency/.test(blank.text)], [2, true, true], blank.text);
  for (const row of ['Storage,12.000,shop,EUR', 'Storage,free,shop,EUR']) {
    const r = bill(`${FULL}${row}\n`);
    assert.equal(r.code, 2, row);
    assert.doesNotMatch(r.text, /charges/, row);
  }
  assert.equal(bill(`${HEAD}Compute,-5.00,shop,EUR\n`).code, 2);
  assert.equal(bill(FULL, ['--cost', 'Price', '--by', 'Service', '--currency', 'Currency']).code, 2);
  assert.equal(bill(FULL, ['--cost', 'Cost']).code, 2);
});
