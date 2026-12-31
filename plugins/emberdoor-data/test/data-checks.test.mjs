/** Data products, quality rules and loads (ROADMAP M115, REQ-CONS-TECH-030, -031, -032). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const made = [];
after(() => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));
/** A folder with the given files; objects are written as JSON. */
function folder(files) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'check-')));
  made.push(dir);
  for (const [rel, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), typeof body === 'string' ? body : JSON.stringify(body));
  }
  return dir;
}
function run(script, cwd, ...args) {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL(`../scripts/${script}.mjs`, import.meta.url)), ...args], { cwd, encoding: 'utf8', timeout: 60_000 });
  return { code: r.status, text: `${r.stdout}${r.stderr}` };
}

const { checkRegister, loadDescriptions } = await import('../../emberdoor-core/lib/registers.mjs');
const loaded = loadDescriptions({ pluginsDir: fileURLToPath(new URL('../..', import.meta.url)), enabled: null });
const [product] = loaded.registers.get('data-products').d.example;
const web = loaded.registers.get('landscape').d.example.map((r) => ({ ...r, id: 'web' })).slice(0, 1);
const products = (row, more = {}) => {
  const root = folder({ '.emberdoor/config.json': {}, 'data/orders.schema.json': {}, '.emberdoor/registers/landscape.json': { register: 'landscape', rows: web }, ...(row ? { '.emberdoor/registers/data-products.json': { register: 'data-products', rows: [row] } } : {}), ...more });
  const r = checkRegister('data-products', { root, on: '2026-12-31', loaded });
  return [r.code, [...new Set(r.findings.map((f) => f.rule))]];
};

test('data products: an owner, a schema and known readers 0; an unknown reader or no privacy review 1; no register 2', () => {
  assert.deepEqual(products(product), [0, []]);
  assert.deepEqual(products({ ...product, readers: ['web', 'old-report'] }), [1, ['unknown-reference']]);
  assert.deepEqual(products({ ...product, personalData: true }), [1, ['privacy-review-missing']]);
  assert.equal(products({ ...product, schemaPath: 'data/none.json' })[0], 1);
  assert.equal(products(null)[0], 2);
});

const RULES = { columns: { id: { notNull: true, unique: true }, total: { range: [0, 100] }, state: { enum: ['open', 'paid'] } } };
const quality = (data, { rules = RULES, name = 'd.csv' } = {}) => run('check-data-quality', folder({ 'r.json': rules, [name]: data }), '--rules', 'r.json', '--data', name);

test('quality: no rule broken 0 with the number of rows; broken ones 1 with how many and the first row', () => {
  const good = quality('id,total,state\n1,10,open\n2,99.5,paid\n');
  assert.equal(good.code, 0, good.text);
  assert.match(good.text, /^2 rows/);
  const bad = quality('id,total,state\n1,10,open\n1,101,lost\n,x,paid\n');
  assert.equal(bad.code, 1);
  assert.match(bad.text, /id notNull: 1 of 3 rows, the first is row 3/);
  assert.match(bad.text, /id unique: 1 of 3 rows, the first is row 2/);
  assert.match(bad.text, /total range: 2 of 3 rows, the first is row 2/);
  assert.match(bad.text, /state enum: 1 of 3 rows/);
  assert.doesNotMatch(bad.text, /lost|101/, 'the values stay in the file');
  assert.equal(quality([{ id: 1, total: 5, state: 'open' }], { name: 'd.json' }).code, 0);
});

test('quality: a missing column, an empty snapshot and a rule nobody knows are not measured', () => {
  assert.match(quality('id,total\n1,1\n').text, /column-missing: state/);
  assert.equal(quality('id,total\n1,1\n').code, 2);
  assert.match(quality('id,total,state\n').text, /no-rows/);
  assert.equal(quality('id,total,state\n').code, 2);
  assert.equal(quality('').code, 2);
  assert.equal(quality('id\n1\n', { rules: { columns: { id: { looksRight: true } } } }).code, 2);
  assert.equal(quality('id\n1\n', { rules: { columns: {} } }).code, 2);
  assert.equal(quality('id;total;state\n1;1.234,50;open\n').code, 1, 'an amount written in the Italian way is not a number here, and it is said');
});

const load = { product: 'orders', endedAt: '2026-12-31T06:00:00Z', ok: true, sourceRows: 100, loadedRows: 98, rejectedRows: 2 };
const loads = (list, now = '2026-12-31T12:00:00Z', row = product) => run('check-data-loads', folder({ 'p.json': { register: 'data-products', rows: [{ ...row, freshMinutes: 360 }] }, 'l.json': list }), '--products', 'p.json', '--loads', 'l.json', '--now', now);

test('loads: as old as the target 0, a second older 1 with both numbers, rows that do not add up 1', () => {
  assert.equal(loads([load]).code, 0, loads([load]).text);
  const late = loads([load], '2026-12-31T12:00:01Z');
  assert.equal(late.code, 1);
  assert.match(late.text, /361 minutes old, the target is 360/);
  const lost = loads([{ ...load, rejectedRows: undefined }]);
  assert.equal(lost.code, 1);
  assert.match(lost.text, /unreconciled/);
});

test('loads: a failed load does not count, and with no load, no zone or no counts nothing is measured', () => {
  assert.equal(loads([{ ...load, ok: false }]).code, 2);
  assert.equal(loads([{ ...load, endedAt: '2026-12-31T06:00:00' }]).code, 2);
  assert.equal(loads([{ ...load, sourceRows: undefined }]).code, 2);
  assert.equal(loads([]).code, 2);
  assert.equal(loads({}).code, 2);
  assert.equal(loads([{ ...load, endedAt: '2027-01-01T06:00:00Z' }]).code, 2);
});

test('loads: 30 February is no day, in a load or in --now: not measured, and never read as 2 March', () => {
  assert.equal(loads([{ ...load, endedAt: '2026-03-02T07:00:00Z' }], '2026-03-02T12:00:00Z').code, 0);
  assert.equal(loads([{ ...load, endedAt: '2026-02-30T07:00:00Z' }], '2026-03-02T12:00:00Z').code, 2);
  assert.equal(loads([{ ...load, endedAt: '2026-03-02T07:00:00Z' }], '2026-02-30T12:00:00Z').code, 2);
});

test('the CSV reader is the same file in every plugin that has it', () => {
  const text = (plugin) => fs.readFileSync(new URL(`../../${plugin}/lib/csv.mjs`, import.meta.url), 'utf8');
  for (const plugin of ['emberdoor-data', 'emberdoor-platforms']) assert.equal(text(plugin), text('emberdoor-research'), plugin);
});
