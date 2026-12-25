import './fixtures/own-home.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from '../scripts/metric-compute.mjs';
import { checkRows } from '../../emberdoor-core/lib/registers.mjs';

const description = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'registers', 'metric-registry.json'), 'utf8'));
const [row] = description.example;

const project = (rows, exports = {}) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'metric-'));
  const put = (rel, text) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); };
  put('.emberdoor/registers/metric-registry.json', JSON.stringify({ register: 'metric-registry', rows }));
  for (const [rel, text] of Object.entries(exports)) put(rel, text);
  return root;
};
const compute = (rows, csv, extra = {}) => run(['--metric', rows[0].metric, '--root', project(rows, csv === null ? extra : { 'exports/trials.csv': csv, ...extra })]);
const judge = (rows) => checkRows(description, rows, { on: '2026-12-24' });
const sum = { ...row, metric: 'revenue', aggregate: 'sum', column: 'amount', per: undefined, numeratorSet: undefined, denominatorSet: undefined, unit: 'EUR' };

test('M106: two checks naming one metric with different definitions exit 1', () => {
  const two = [row, { ...row, id: 'use-2', usedBy: 'board-report', column: 'paid' }];
  const r = judge(two);
  assert.equal(r.code, 1);
  assert.equal(r.findings[0].rule, 'two-definitions');
  assert.equal(compute(two, 'converted,started\n1,2\n').code, 1);
  assert.equal(judge([row, { ...row, id: 'use-2', usedBy: 'board-report' }]).code, 0);
});

test('REQ-CMP-008: a rate whose two sets differ exits 1 and names both', () => {
  const bad = { ...row, denominatorSet: 'all visitors' };
  const r = judge([bad]);
  assert.equal(r.code, 1);
  assert.match(r.findings[0].message, /all visitors/);
  const c = compute([bad], 'converted,started\n1,2\n');
  assert.equal(c.code, 1);
  assert.match(c.reason, /trials started in the month.*all visitors/);
});

test('REQ-K410B-006: a value comes with its window, rows and source file', () => {
  const r = compute([row], 'converted,started\n1,4\n2,8\n');
  assert.deepEqual([r.code, r.value, r.rows, r.window, r.export], [0, 0.25, 2, '2026-11', 'exports/trials.csv']);
  assert.equal(compute([sum], 'amount;note\n10;"a;b"\n0;x\n').value, 10);
});

test('REQ-CMP-008: empty, missing, non-numeric and cut data is not measured, never 0', () => {
  for (const [csv, why] of [
    ['amount,n\n,1\n', /empty in data row 1/],
    ['other\n1\n', /no column "amount"/],
    ['amount\nn/a\n', /not a number/],
    ['amount\n', /no data row/],
    ['amount\n10\n\n5\n', /empty in data row 2/],
    ['amount,x\n1,2\n3\n', /may be cut/],
    ['', /empty/],
  ]) {
    const r = compute([sum], csv);
    assert.equal(r.code, 2, JSON.stringify(csv));
    assert.equal(r.value, undefined);
    assert.match(r.reason, why, JSON.stringify(csv));
  }
  const partial = compute([{ ...sum, rowLimit: 2 }], 'amount\n1\n2\n');
  assert.equal(partial.code, 2);
  assert.match(partial.reason, /partial export/);
  assert.equal(compute([row], 'converted,started\n0,0\n').code, 2);
  assert.equal(compute([row], 'converted,started\n0,4\n').value, 0);
});

test('REQ-CMP-008: a row limit that cannot be read is not measured, not ignored', () => {
  for (const rowLimit of ['1000 rows', 'none', 0, -5, 2.5]) {
    const r = compute([{ ...sum, rowLimit }], 'amount\n1\n2\n');
    assert.equal(r.code, 2, String(rowLimit));
    assert.match(r.reason, /rowLimit/);
  }
  assert.equal(compute([{ ...sum, rowLimit: '' }], 'amount\n1\n2\n').value, 3);
  assert.equal(compute([{ ...sum, rowLimit: '3' }], 'amount\n1\n2\n').value, 3);
});

test('REQ-CMP-008: empty rows at the end of a one-column export are empty, not dropped', () => {
  for (const csv of ['amount\n10\n\n', 'amount\r\n10\r\n\r\n\r\n']) {
    const r = compute([sum], csv);
    assert.equal(r.code, 2, JSON.stringify(csv));
    assert.match(r.reason, /empty in data row 2/);
  }
  assert.equal(compute([sum], 'amount\r\n10\r\n').value, 10);
  assert.equal(compute([sum], 'amount,n\n10,1\n\n\n').value, 10);
});

test('an export outside the project, by path or by link, is not read', { skip: process.platform === 'win32' }, () => {
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'out-'));
  fs.writeFileSync(path.join(outside, 'x.csv'), 'amount\n1\n');
  assert.equal(compute([{ ...sum, export: path.join(outside, 'x.csv') }], null).code, 2);
  const root = project([sum]);
  fs.mkdirSync(path.join(root, 'exports'));
  fs.symlinkSync(path.join(outside, 'x.csv'), path.join(root, 'exports', 'trials.csv'));
  const r = run(['--metric', 'revenue', '--root', root]);
  assert.match(r.reason, /outside the project/);
});

test('no registry or an unknown metric is not measured', () => {
  assert.equal(run(['--metric', 'x', '--root', fs.mkdtempSync(path.join(os.tmpdir(), 'm-'))]).code, 2);
  assert.equal(run(['--metric', 'x', '--root', project([row])]).code, 2);
});
