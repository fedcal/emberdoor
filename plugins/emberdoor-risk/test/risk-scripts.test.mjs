/** evidence-log and check-model-runs (ROADMAP M125, REQ-CONS-FIN-035 and -038). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'risk-')));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const script = (name) => fileURLToPath(new URL(`../scripts/${name}.mjs`, import.meta.url));
const run = (name, ...args) => { const r = spawnSync(process.execPath, [script(name), ...args], { cwd: tmp, encoding: 'utf8', timeout: 30_000 }); return { code: r.status, text: `${r.stdout}${r.stderr}` }; };
let n = 0;
const folder = (files) => { const dir = path.join(tmp, `c${n += 1}`); for (const [rel, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), text); } return dir; };
const lastOf = (dir) => { try { return createHash('sha256').update(fs.readFileSync(path.join(dir, 'evidence-log.jsonl'), 'utf8').trimEnd().split('\n').at(-1)).digest('hex'); } catch { return null; } };
const add = (dir, file, last = lastOf(dir)) => run('evidence-log', 'add', dir, file, '--collector', 'Ada Example', '--source', 'Bank portal, export of March', ...(last ? ['--last', last] : []));

function collected(count) {
  const dir = folder(Object.fromEntries(Array.from({ length: count }, (_, i) => [`file-${i + 1}.csv`, `row ${i + 1}`])));
  for (let i = 1; i <= count; i += 1) assert.equal(add(dir, `file-${i}.csv`).code, 0);
  return dir;
}

test('the end of the log is held against the fingerprint somebody noted: with none, 2', () => {
  const dir = collected(3);
  const noted = lastOf(dir);
  const log = path.join(dir, 'evidence-log.jsonl');
  const whole = fs.readFileSync(log, 'utf8');
  assert.equal(run('evidence-log', 'check', dir).code, 2);
  assert.equal(run('evidence-log', 'check', dir, '--last', noted).code, 0);
  fs.writeFileSync(log, whole.replace(/[^\n]+\n$/, ''));
  const cut = run('evidence-log', 'check', dir, '--last', noted);
  assert.equal(cut.code, 1, 'the last line taken off');
  assert.match(cut.text, /file-3\.csv is in the folder and not in the log/);
  fs.writeFileSync(log, whole.replace(/Ada Example(?![\s\S]*Ada Example)/, 'Bob Example'));
  assert.equal(run('evidence-log', 'check', dir, '--last', noted).code, 1, 'the last line changed');
  assert.equal(run('evidence-log', 'check', dir, '--last', 'abc').code, 2);
});

test('a log with one line and its file is whole', () => {
  const dir = collected(1);
  const r = run('evidence-log', 'check', dir, '--last', lastOf(dir));
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /Last fingerprint: [0-9a-f]{64}/);
});

test('a line changed after the fact breaks the next one, and line 7 is named', () => {
  const dir = collected(7);
  const log = path.join(dir, 'evidence-log.jsonl');
  const lines = fs.readFileSync(log, 'utf8').trimEnd().split('\n');
  fs.writeFileSync(log, `${lines.map((l, i) => (i === 5 ? l.replace('Bank portal', 'My desk') : l)).join('\n')}\n`);
  const r = run('evidence-log', 'check', dir);
  assert.equal(r.code, 1);
  assert.match(r.text, /^line 7 does not follow/m);
  fs.writeFileSync(log, `${lines.filter((_, i) => i !== 3).join('\n')}\n`);
  assert.equal(run('evidence-log', 'check', dir).code, 1, 'a line taken out');
  assert.equal(add(dir, 'file-1.csv').code, 2, 'nothing is added to a broken log');
});

test('a line whose time is on no day of the calendar is named', () => {
  const dir = collected(1);
  const log = path.join(dir, 'evidence-log.jsonl');
  const whole = fs.readFileSync(log, 'utf8');
  for (const [time, code] of [['2026-03-02T10:00:00.000Z', 0], ['2026-02-30T10:00:00.000Z', 1], ['30 February 2026', 1], ['soon', 1]]) {
    fs.writeFileSync(log, whole.replace(/"time":"[^"]*"/, `"time":"${time}"`));
    const r = run('evidence-log', 'check', dir, '--last', lastOf(dir));
    assert.equal(r.code, code, `${time}: ${r.text}`);
    if (code) assert.match(r.text, /^line 1 has a time that is not one/m);
  }
});

test('a file changed or gone since it was collected is named', () => {
  const dir = collected(2);
  fs.writeFileSync(path.join(dir, 'file-2.csv'), 'other');
  const r = run('evidence-log', 'check', dir);
  assert.equal(r.code, 1);
  assert.match(r.text, /file-2\.csv changed/);
  fs.rmSync(path.join(dir, 'file-1.csv'));
  assert.match(run('evidence-log', 'check', dir).text, /file-1\.csv is not there/);
});

test('no log, an empty one and a file outside the case are not measured', () => {
  assert.equal(run('evidence-log', 'check', folder({ 'a.csv': 'x' })).code, 2);
  assert.equal(run('evidence-log', 'check', folder({ 'evidence-log.jsonl': '\n' })).code, 2);
  assert.equal(run('evidence-log', 'check', path.join(tmp, 'none')).code, 2);
  const dir = folder({ 'a.csv': 'x' });
  fs.writeFileSync(path.join(tmp, 'outside.csv'), 'x');
  assert.equal(add(dir, '../outside.csv').code, 2);
  assert.equal(run('evidence-log', 'add', dir, 'a.csv').code, 2);
  assert.ok(!fs.existsSync(path.join(dir, 'evidence-log.jsonl')));
});

const sha = (t) => createHash('sha256').update(t).digest('hex');
const model = (over = {}, files = {}) => {
  const doc = { model: 'reserve', seed: 7, inputs: [{ path: 'in.csv', sha256: sha('in') }], runs: [{ on: '2026-12-01', outputs: ['1/out.csv'] }, { on: '2026-12-02', outputs: ['2/out.csv'] }], ...over };
  const dir = folder({ 'in.csv': 'in', '1/out.csv': 'a', '2/out.csv': 'a', ...files, 'runs.json': JSON.stringify(doc) });
  return run('check-model-runs', path.join(dir, 'runs.json'));
};

test('two runs with the same seed and inputs: the same files 0, different ones 1', () => {
  assert.equal(model().code, 0);
  const r = model({}, { '2/out.csv': 'b' });
  assert.equal(r.code, 1);
  assert.match(r.text, /2\/out\.csv differs from 1\/out\.csv/);
});

test('with no seed, a changed input, one run, or one file named twice there is nothing to compare', () => {
  assert.equal(model({ seed: undefined }).code, 2);
  assert.match(model({ seed: undefined }).text, /no seed/);
  assert.equal(model({ seed: 'none' }).code, 0, 'a model with no chance in it says so');
  assert.equal(model({}, { 'in.csv': 'other' }).code, 2);
  assert.equal(model({ runs: [{ outputs: ['1/out.csv'] }] }).code, 2);
  assert.equal(model({ runs: [{ outputs: ['1/out.csv'] }, { outputs: ['./1/out.csv'] }] }).code, 2);
  assert.equal(model({ runs: [{ outputs: ['1/out.csv'] }, { outputs: ['3/out.csv'] }] }).code, 2);
  assert.equal(run('check-model-runs').code, 2);
});

test('a file taken off the end is not hidden by adding another: add asks for the fingerprint that was noted', () => {
  const dir = collected(3);
  const noted = lastOf(dir);
  const log = path.join(dir, 'evidence-log.jsonl');
  fs.writeFileSync(log, fs.readFileSync(log, 'utf8').replace(/[^\n]+\n$/, ''));
  fs.rmSync(path.join(dir, 'file-3.csv'));
  fs.writeFileSync(path.join(dir, 'other.csv'), 'x');
  const before = fs.readFileSync(log, 'utf8');
  const blind = add(dir, 'other.csv', '');
  assert.equal(blind.code, 2);
  assert.ok(!blind.text.includes(lastOf(dir)), 'it does not hand over the answer');
  assert.match(add(dir, 'other.csv', noted).text, /does not end with the fingerprint you noted/);
  assert.equal(fs.readFileSync(log, 'utf8'), before);
  fs.rmSync(log);
  assert.equal(add(dir, 'other.csv', noted).code, 2, 'a log that is gone');
});
