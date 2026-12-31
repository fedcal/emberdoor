/** evidence-index.v1 and evidence-pack (ROADMAP M113, REQ-CONS-FIN-006, REQ-CONS-IND-026 and -008). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { evidenceIndexProblems, rollupOf, STATES, STATEMENT } from '../lib/evidence-index.mjs';

const SCRIPT = fileURLToPath(new URL('../scripts/evidence-pack.mjs', import.meta.url));
const SCHEMAS = fileURLToPath(new URL('../schemas/', import.meta.url));
const schema = (id) => JSON.parse(fs.readFileSync(path.join(SCHEMAS, `${id}.schema.json`), 'utf8'));
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pack-')));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const hash = (text) => createHash('sha256').update(text).digest('hex');
let n = 0;

const REVIEW = { required: false, reviewerRole: null, status: 'not-requested', reviewer: null, date: null, reviewerStatement: null };
const paper = (id, inputs, more) => ({
  schema: 'workpaper.v1', producedBy: 'books-preparer', id, engagement: 'eng-1', department: 'emberdoor-accounting', title: id, period: '2026-11', preparedOn: '2026-12-02', intendedUsers: ['self'],
  inputs: inputs.map(([p, text]) => ({ path: p, sha256: hash(text) })), sources: [], body: `out/${id}.md`, computed: [], limitations: [], reservedAct: null, reliance: 'internal-use-only', professionalReview: REVIEW, ...more,
});
function project(papers) {
  const root = path.join(tmp, `p${n += 1}`);
  const put = (name, text) => { const f = path.join(root, name); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
  put('.emberdoor/config.json', '{}');
  put('books/a.csv', 'a'); put('books/b.csv', 'b'); put('books/c d.csv', 'c');
  for (const p of papers) { put(`out/${p.id}.md`, `# ${p.id}\n`); put(`.emberdoor/workpapers/${p.id}.json`, JSON.stringify(p)); }
  const run = (...args) => { const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: root, encoding: 'utf8', timeout: 30_000 }); return { code: r.status, text: `${r.stdout}${r.stderr}` }; };
  return { root, put, run, build: (...more) => run('--engagement', 'eng-1', '--out', 'pack', '--on', '2026-12-31', ...more) };
}
const three = () => [paper('one', [['books/a.csv', 'a']]), paper('two', [['books/a.csv', 'a'], ['books/b.csv', 'b']]), paper('three', [['books/c d.csv', 'c']])];
const index = (root) => JSON.parse(fs.readFileSync(path.join(root, 'pack', 'index.json'), 'utf8'));

test('a pack of three workpapers lists every input of each with its fingerprint, and verifies', () => {
  const p = project(three());
  const r = p.build();
  assert.equal(r.code, 0, r.text);
  const doc = index(p.root);
  const rows = Object.fromEntries(doc.rows.map((x) => [x.record, x]));
  assert.equal(rows['books/a.csv'].sha256, hash('a'));
  assert.deepEqual(rows['books/a.csv'].references, ['one', 'two']);
  assert.ok(rows['books/b.csv'] && rows['books/c d.csv'] && rows['out/two.md'], 'the documents are in it as well');
  assert.equal(doc.rollup, 'evidence-complete');
  assert.equal(fs.statSync(path.join(p.root, 'pack', rows['books/a.csv'].path)).mode & 0o222, 0, 'the copies are read-only');
  assert.equal(p.run('--verify', 'pack').code, 0);
});

test('a file that changed, went away or was added after the pack was made exits 1 and is named', () => {
  const p = project(three());
  p.build();
  const file = path.join(p.root, 'pack', 'files', 'books', 'b.csv');
  fs.chmodSync(file, 0o644); fs.writeFileSync(file, 'B');
  const changed = p.run('--verify', 'pack');
  assert.equal(changed.code, 1);
  assert.match(changed.text, /books\/b\.csv.*changed/);
  fs.rmSync(file);
  assert.match(p.run('--verify', 'pack').text, /books\/b\.csv.*not there/);
  p.put('pack/files/more.txt', 'x');
  assert.match(p.run('--verify', 'pack').text, /more\.txt.*not in the index/);
});

test('nothing is built with a missing input: 2; with one that changed since the work: 1; with no workpaper: 2', () => {
  const missing = project([paper('one', [['books/none.csv', 'x']])]);
  const r = missing.build();
  assert.equal(r.code, 2, 'the requirement asks for 2 here (REQ-CONS-FIN-006, 3)');
  assert.match(r.text, /books\/none\.csv/);
  assert.equal(project([paper('one', [['books/none.csv', 'x']]), paper('two', [['books/a.csv', 'before']])]).build().code, 2, 'also beside one that changed');
  assert.ok(!fs.existsSync(path.join(missing.root, 'pack')));
  const changed = project([paper('one', [['books/a.csv', 'before']])]);
  assert.equal(changed.build().code, 1);
  assert.ok(!fs.existsSync(path.join(changed.root, 'pack')));
  const none = project([paper('one', [['books/a.csv', 'a']], { engagement: null })]);
  assert.equal(none.build().code, 2);
  assert.match(none.build().text, /no workpaper/);
  assert.equal(project([]).build().code, 2);
});

test('a broken workpaper among the kept ones is not passed over, and a folder with files is not written into', () => {
  const p = project(three());
  p.put('.emberdoor/workpapers/bad.json', '{');
  assert.equal(p.build().code, 2);
  fs.rmSync(path.join(p.root, '.emberdoor/workpapers/bad.json'));
  p.put('pack/mine.txt', 'x');
  assert.equal(p.build().code, 2);
  assert.equal(fs.readFileSync(path.join(p.root, 'pack/mine.txt'), 'utf8'), 'x');
});

test('a period keeps only its workpapers, and a review that is waiting is an open decision', () => {
  const wait = { ...REVIEW, required: true, reviewerRole: 'accountant', status: 'requested' };
  const p = project([paper('one', [['books/a.csv', 'a']]), paper('two', [['books/b.csv', 'b']], { period: '2026-12', professionalReview: wait })]);
  assert.equal(p.build('--period', '2026-12').code, 0);
  const doc = index(p.root);
  assert.ok(!doc.rows.some((x) => x.record === 'books/a.csv'));
  assert.match(doc.openDecisions[0], /two.*accountant/);
  assert.equal(p.run('--engagement', 'eng-1', '--out', 'p2', '--period', '2020-01').code, 2);
});

const row = (more) => ({ record: 'risk file', state: 'present', path: 'books/a.csv', sha256: null, ask: null, ownerRole: 'quality', owner: null, attestedBy: null, attestedOn: null, references: [], ...more });
const doc = (rows, more) => ({ schema: 'evidence-index.v1', producedBy: 'x', pack: null, packVersion: null, facts: [], openDecisions: [], rows, rollup: rollupOf(rows), hidden: [], statement: STATEMENT, generatedOn: '2026-12-31', ...more });

test('the states are one closed list with no verdict in it, and the whole is complete only when no row is open', () => {
  const s = schema('evidence-index.v1');
  assert.deepEqual(s.properties.rows.items.properties.state.enum, [...STATES]);
  assert.deepEqual(s.properties.rollup.enum, ['evidence-complete', 'evidence-incomplete']);
  assert.equal(rollupOf([]), 'evidence-complete');
  for (const state of STATES) assert.equal(rollupOf([row({ state })]), ['present', 'attested', 'not-applicable'].includes(state) ? 'evidence-complete' : 'evidence-incomplete', state);
  assert.deepEqual(evidenceIndexProblems(doc([row({ state: 'missing', path: null, ask: 'Who keeps it?' })], { rollup: 'evidence-complete' })).length, 1);
});

test('no field called state or rollup in any contract or register holds a verdict', () => {
  const verdict = /complian|certified|approved/i;
  const seen = [];
  const walk = (o, at, file) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o.enum) && /\/(state|rollup)$/.test(at)) { seen.push(at); assert.doesNotMatch(o.enum.join(' '), verdict, `${file} ${at}`); }
    for (const [k, v] of Object.entries(o)) walk(v, `${at}/${k}`, file);
  };
  for (const f of fs.readdirSync(SCHEMAS)) walk(JSON.parse(fs.readFileSync(path.join(SCHEMAS, f), 'utf8')), '', f);
  const plugins = path.resolve(SCHEMAS, '..', '..');
  for (const name of fs.readdirSync(plugins)) {
    const dir = path.join(plugins, name, 'registers');
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json'))) {
      const { fields } = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
      if (fields?.state?.values) { seen.push(f); assert.doesNotMatch(fields.state.values.join(' '), verdict, f); }
    }
  }
  assert.ok(seen.length > 5, 'the walk found the fields');
});

test('a row says who attested, where the file is or what to ask, and the statement is not rewritten', () => {
  assert.deepEqual(evidenceIndexProblems(doc([])), []);
  assert.deepEqual(evidenceIndexProblems(doc([row()])), []);
  assert.match(evidenceIndexProblems(doc([row({ state: 'attested' })])).join(), /attestedBy/);
  assert.deepEqual(evidenceIndexProblems(doc([row({ state: 'attested', attestedBy: 'Ada Example', attestedOn: '2026-12-01' })])), []);
  assert.match(evidenceIndexProblems(doc([row({ attestedBy: 'Ada Example' })])).join(), /attestedBy/);
  assert.match(evidenceIndexProblems(doc([row({ path: null })])).join(), /path/);
  assert.match(evidenceIndexProblems(doc([row({ state: 'missing', path: null })])).join(), /ask/);
  assert.match(evidenceIndexProblems(doc([], { statement: `${STATEMENT} ` })).join(), /statement/);
  assert.match(evidenceIndexProblems(doc([row(), row()])).join(), /twice/);
});

test('an index of the project is checked against its files: 0, 1 when one is not there, 2 when it cannot be read', () => {
  const p = project([]);
  p.put('ok.json', JSON.stringify(doc([row()])));
  assert.equal(p.run('--index', 'ok.json').code, 0, p.run('--index', 'ok.json').text);
  p.put('gone.json', JSON.stringify(doc([row({ path: 'books/z.csv' })])));
  const gone = p.run('--index', 'gone.json');
  assert.equal(gone.code, 1);
  assert.match(gone.text, /books\/z\.csv/);
  p.put('compliant.json', JSON.stringify(doc([row({ state: 'compliant' })])));
  assert.equal(p.run('--index', 'compliant.json').code, 1);
  p.put('empty.json', JSON.stringify(doc([])));
  assert.match(p.run('--index', 'empty.json').text, /no row/);
  assert.equal(p.run('--index', 'nothing.json').code, 2);
  assert.equal(p.run().code, 2);
  assert.equal(p.run('--verify', 'nothing').code, 2);
});

test('the receipt of M94, the workpaper and the index share only the fields listed here', () => {
  // AUTHORING.md, section 4, says what the shared one means in each. A new shared name must be explained there first.
  const names = (id) => Object.keys(schema(id).properties);
  const receipt = names('receipt.v1');
  const shared = (id) => names(id).filter((f) => receipt.includes(f) && !['schema', 'producedBy'].includes(f));
  assert.deepEqual(shared('workpaper.v1'), ['limitations']);
  assert.deepEqual(shared('evidence-index.v1'), []);
  assert.deepEqual(names('evidence-index.v1').filter((f) => names('workpaper.v1').includes(f)), ['schema', 'producedBy']);
  assert.match(fs.readFileSync(path.resolve(SCHEMAS, '../../../AUTHORING.md'), 'utf8'), /`limitations` of a receipt/);
});

test('fingerprints taken out of the index of a pack: a file that has none was not compared, 2', () => {
  const p = project(three());
  p.build();
  const index = path.join(p.root, 'pack', 'index.json');
  const doc = JSON.parse(fs.readFileSync(index, 'utf8'));
  fs.chmodSync(index, 0o644);
  fs.writeFileSync(index, JSON.stringify({ ...doc, rows: doc.rows.map((r) => ({ ...r, sha256: null })) }));
  const r = p.run('--verify', 'pack');
  assert.equal(r.code, 2, r.text);
  assert.match(r.text, /no fingerprint/);
  assert.doesNotMatch(r.text, /No file differs/);
});
