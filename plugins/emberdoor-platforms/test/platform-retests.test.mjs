/** The retests before a platform release (ROADMAP M118, REQ-CONS-TECH-063 and -064). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { checkRegister, checkRows, loadDescriptions } from '../../emberdoor-core/lib/registers.mjs';

const PLUGINS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const loaded = loadDescriptions({ pluginsDir: PLUGINS, enabled: null });
const d = (id) => loaded.registers.get(id).d;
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
