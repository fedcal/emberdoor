/** compare-behaviour (ROADMAP M115, REQ-CMP-002). */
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

const PROGRAM = (body) => `let s = ''; process.stdin.on('data', (d) => { s += d; }).on('end', () => { const n = JSON.parse(s).n; ${body} });`;
const spec = (more) => ({ cases: 'cases', old: 'out/old', new: 'out/new', oldCommand: [process.execPath, 'old.cjs'], newCommand: [process.execPath, 'new.cjs'], ...more });
const compare = (files, more) => run('compare-behaviour', folder({ 'cases/a.json': { n: 1 }, 'cases/b.json': { n: 2 }, 'c.json': spec(more), ...files }), 'c.json');
const old = PROGRAM('console.log(JSON.stringify({ twice: n * 2, at: 1 }))');

test('old and new code on the same inputs: the same 0, one case that differs 1 and is named', () => {
  const same = compare({ 'old.cjs': old, 'new.cjs': PROGRAM('console.log(JSON.stringify({ at: 1, twice: n + n }))') });
  assert.equal(same.code, 0, same.text);
  assert.match(same.text, /2 cases: 2 same/);
  const other = compare({ 'old.cjs': old, 'new.cjs': PROGRAM('console.log(JSON.stringify({ at: 1, twice: n + 1 }))') });
  assert.equal(other.code, 1);
  assert.match(other.text, /b\.json: different/);
  assert.doesNotMatch(other.text, /a\.json: different/);
});

test('a case the new code cannot answer is missing, and an output of an earlier run does not stand for it', () => {
  const r = compare({ 'old.cjs': old, 'new.cjs': PROGRAM('if (n === 2) process.exit(1); console.log(JSON.stringify({ twice: n * 2, at: 1 }))'), 'out/new/b.json': { twice: 4, at: 1 } });
  assert.equal(r.code, 1);
  assert.match(r.text, /b\.json: missing/);
});

const drift = { 'old.cjs': old, 'new.cjs': PROGRAM('console.log(JSON.stringify({ twice: n * 2, at: 99 }))') };
test('a field left out is listed with its reason, and needs one', () => {
  const r = compare(drift, { exclude: [{ field: 'at', reason: 'a clock' }] });
  assert.equal(r.code, 0);
  assert.match(r.text, /left out: at: a clock/);
  assert.equal(compare(drift, { exclude: [{ field: 'at' }] }).code, 2);
});

test('an accepted difference names the person and the day, and is not counted as the same', () => {
  const accepted = ['a.json', 'b.json'].map((c) => ({ case: c, by: 'Ada Example', on: '2026-12-30', reason: 'new clock' }));
  const r = compare(drift, { accepted });
  assert.equal(r.code, 0);
  assert.match(r.text, /a\.json: accepted by Ada Example on 2026-12-30/);
  assert.match(r.text, /0 same, 2 accepted/);
  assert.equal(compare(drift, { accepted: accepted.slice(1) }).code, 1);
});

test('old code that cannot be run rests on its recorded outputs, and with none there is nothing to compare', () => {
  const recorded = compare({ 'new.cjs': old, 'out/old/a.json': { twice: 2, at: 1 }, 'out/old/b.json': { twice: 4, at: 1 } }, { oldCommand: null });
  assert.equal(recorded.code, 0, recorded.text);
  assert.match(recorded.text, /rests on its recorded outputs/);
  assert.equal(compare({ 'new.cjs': old }, { oldCommand: null }).code, 2);
  assert.equal(run('compare-behaviour', folder({ 'c.json': spec(), 'cases/.keep': '' }), 'c.json').code, 2, 'no input');
});
