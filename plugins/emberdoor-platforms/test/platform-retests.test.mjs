/** The retests before a platform release (ROADMAP M118, REQ-CONS-TECH-063 and -064). */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { loadSchema, validate } from '../../emberdoor-core/lib/emberdoor.mjs';
import { checkRegister, checkRows, loadDescriptions } from '../../emberdoor-core/lib/registers.mjs';

const PLUGINS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const loaded = loadDescriptions({ pluginsDir: PLUGINS, enabled: null });
const d = (id) => loaded.registers.get(id).d;
const SCHEMAS = path.join(PLUGINS, 'emberdoor-core', 'schemas');
const ON = '2026-12-31';
const made = [];
after(() => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));

/** rows { register: rows[] }, files: paths that exist. Checked as the command does. */
function check(id, rows, files = [], on = ON) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'reg-')));
  made.push(root);
  const put = (rel, text) => { const file = path.join(root, rel); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
  put('.emberdoor/config.json', '{}');
  for (const [name, list] of Object.entries(rows)) put(`.emberdoor/registers/${name}.json`, JSON.stringify({ register: name, rows: list }));
  for (const file of files) put(file, 'x');
  return checkRegister(id, { root, on, loaded });
}
const rules = (r) => [...new Set(r.findings.map((f) => f.rule))].sort();
/** The rules a changed first example row breaks. Other registers and files are not asked about here. */
const broken = (id, change, on = ON) => rules(checkRows(d(id), [{ ...d(id).example[0], ...change }, ...d(id).example.slice(1)], { on, files: false }));

/** What the published schema says of a document; validate gives a list, or { errors }. */
const schemaErrors = (doc) => { const { schema, dir } = loadSchema(doc.schema, SCHEMAS); const r = validate(schema, doc, { schemaDir: dir }); return Array.isArray(r) ? r : r.errors; };
const id = 'platform-retests';
const [row] = d(id).example;
const others = { customisations: [{ ...d('customisations').example[0], id: row.customisation }], 'platform-profile': d('platform-profile').example };

test('one retest per customisation: 0; one customisation with none: 1 and named; no register: 2', () => {
  assert.equal(check(id, { ...others, [id]: [row] }).code, 0);
  const more = { ...others, customisations: [...others.customisations, { ...others.customisations[0], id: 'cust-9', item: 'Another one' }] };
  const r = check(id, { ...more, [id]: [row] });
  assert.equal(r.code, 1);
  assert.deepEqual(rules(r), ['customisation-not-retested']);
  assert.match(JSON.stringify(r.findings), /cust-9/);
  assert.equal(check(id, others).code, 2);
});

test('the vendor date needs its dated page, and the plan ends before that date', () => {
  assert.deepEqual(broken(id, { vendorSource: undefined }), ['missing-field']);
  assert.deepEqual(broken(id, { vendorSource: { title: 'Release page', url: 'https://example.com/r' } }).length, 1, 'a page with no day it was read');
  assert.deepEqual(broken(id, { dueBy: row.releaseOn }), ['retest-after-release']);
});

test('a late retest, a failed one, one in production and a result with no output are findings', () => {
  assert.deepEqual(broken(id, { dueBy: '2026-12-30' }), ['retest-late']);
  assert.deepEqual(broken(id, { dueBy: ON }), []);
  const ran = { state: 'passed', ranOn: '2026-12-20', ranIn: 'test', result: 'out/retest.txt' };
  assert.deepEqual(broken(id, ran), []);
  assert.deepEqual(broken(id, { ...ran, ranIn: 'production' }), ['ran-in-production']);
  assert.deepEqual(broken(id, { ...ran, state: 'failed' }), ['retest-failed']);
  assert.deepEqual(broken(id, { state: 'passed' }), ['no-result']);
});

test('the plan has one task per customisation, and is not written while one has no retest or no test that names it', () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'rel-')));
  made.push(root);
  const put = (name, rows) => { const file = path.join(root, '.emberdoor', 'registers', `${name}.json`); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify({ register: name, rows })); };
  const plan = (...args) => { const r = spawnSync(process.execPath, [path.join(PLUGINS, 'emberdoor-platforms/scripts/plan-platform-release.mjs'), ...args], { cwd: root, encoding: 'utf8', timeout: 30_000 }); return { code: r.status, text: r.stdout + r.stderr }; };
  const go = () => plan('--release', row.release, '--out', 'plan.json');
  const code = { ...others.customisations[0], id: 'cust-2', kind: 'extension-code' };
  const setting = { ...others.customisations[0], kind: 'configuration' };
  assert.equal(go().code, 2, 'no register');
  put('customisations', [setting, code]);
  put('platform-retests', [row]);
  assert.match(go().text, /cust-2 has no retest/);
  put('platform-retests', [row, { ...row, id: 'rt-2', customisation: 'cust-2', testFile: 'order.test.js' }]);
  fs.writeFileSync(path.join(root, 'order.test.js'), "test('cust-20 order')");
  assert.equal(go().code, 1, 'the test names another customisation');
  assert.equal(fs.existsSync(path.join(root, 'plan.json')), false);
  fs.writeFileSync(path.join(root, 'order.test.js'), "test('cust-2: order')");
  assert.equal(go().code, 0, go().text);
  const doc = JSON.parse(fs.readFileSync(path.join(root, 'plan.json'), 'utf8'));
  assert.deepEqual(schemaErrors(doc), []);
  assert.equal(doc.waves[0].tasks.length, 2);
  assert.equal(doc.waves[0].gate.releaseOn, row.releaseOn);
  assert.equal(plan('--release', 'Another').code, 2);
});

test('no register of this plugin takes a fact of the vendor without the page and the day it was read', () => {
  assert.deepEqual(broken('platform-profile', {}), []);
  assert.deepEqual(broken('platform-profile', { factSource: undefined }), [], 'a profile written for 0.3.9 is still accepted, with advice');
  assert.equal(broken('platform-profile', { factSource: { title: 'Editions', url: 'https://example.com/e' } }).length, 1, 'a page with no day');
  assert.deepEqual(broken(id, { vendorSource: undefined }), ['missing-field']);
});

test('a profile written for 0.3.9, with no page of its own, passes and is told the line to add', () => {
  const old = { id: 'crm-test', family: 'salesforce', vendor: 'Salesforce', product: 'Sales Cloud', edition: 'as shown in your tenant', environment: 'uat', purpose: 'test', tenantOwner: 'Example Company', tenantIsMine: true, exportTool: 'the export command your team uses' };
  const r = checkRows(d('platform-profile'), [old], { on: ON, files: false });
  assert.equal(r.code, 0, JSON.stringify(r));
  assert.deepEqual(r.advice.map((a) => a.rule), ['vendor-fact-without-source']);
  assert.match(r.advice[0].why, /"factSource": \{ "title"/);
  assert.equal(checkRows(d('platform-profile'), [{ ...old, factSource: { title: 'Page', url: 'https://example.com/e', checkedOn: '2026-12-24' } }], { on: '2026-12-31', files: false }).advice, undefined);
});
