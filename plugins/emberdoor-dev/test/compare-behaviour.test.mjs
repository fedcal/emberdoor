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
const spec = (more) => ({ cases: 'cases', old: null, new: null, oldCommand: [process.execPath, 'old.cjs'], newCommand: [process.execPath, 'new.cjs'], ...more });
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
  const r = compare({ 'old.cjs': old, 'new.cjs': PROGRAM('if (n === 2) process.exit(1); console.log(JSON.stringify({ twice: n * 2, at: 1 }))'), 'out/new/b.json': { twice: 4, at: 1 } }, { new: 'out/new' });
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
  const recorded = compare({ 'new.cjs': old, 'out/old/a.json': { twice: 2, at: 1 }, 'out/old/b.json': { twice: 4, at: 1 } }, { old: 'out/old', oldCommand: null });
  assert.equal(recorded.code, 0, recorded.text);
  assert.match(recorded.text, /rests on its recorded outputs/);
  assert.equal(compare({ 'new.cjs': old }, { old: 'out/old', oldCommand: null }).code, 2);
  assert.equal(compare({ 'new.cjs': old }, { oldCommand: null }).code, 2, 'no command and no folder');
  assert.equal(run('compare-behaviour', folder({ 'c.json': spec(), 'cases/.keep': '' }), 'c.json').code, 2, 'no input');
});

/** Every file below a folder with its content, the runs of the script left out. */
const tree = (dir) => Object.fromEntries(fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && !e.parentPath.includes('comparison-run-'))
  .map((e) => { const f = path.join(e.parentPath, e.name); return [path.relative(dir, f), fs.readFileSync(f, 'utf8')]; }));
const FAILS = 'process.exit(1);';

test('recorded outputs are never changed: a run writes only to a new folder of its own', () => {
  const files = { 'cases/a.json': { n: 1 }, 'recorded/old/a.json': { twice: 2, at: 1 }, 'recorded/new/a.json': 'keep me', 'new.cjs': old, 'old.cjs': FAILS };
  for (const oldCode of [FAILS, old]) {
    const dir = folder({ ...files, 'old.cjs': oldCode, 'c.json': spec({ old: 'recorded/old', new: 'recorded/new' }) });
    const before = tree(dir);
    for (const _ of [1, 2]) {
      const r = run('compare-behaviour', dir, 'c.json');
      assert.equal(r.code, 0, r.text);
      assert.equal(/its recorded output was used/.test(r.text), oldCode === FAILS);
    }
    assert.deepEqual(tree(dir), before);
    assert.equal(fs.readdirSync(dir).filter((f) => f.startsWith('comparison-run-')).length, 2);
  }
});

test('a folder outside the comparison is refused, also through a link, and nothing runs', () => {
  const dir = folder({ 'precious/a.json': 'x', 'here/cases/a.json': { n: 1 }, 'here/new.cjs': old, 'here/old.cjs': old, 'here/c.json': spec({ old: '../precious' }) });
  const go = () => run('compare-behaviour', path.join(dir, 'here'), 'c.json');
  assert.equal(go().code, 2);
  fs.symlinkSync(path.join(dir, 'precious'), path.join(dir, 'here/link'));
  fs.writeFileSync(path.join(dir, 'here/c.json'), JSON.stringify(spec({ old: 'link' })));
  const r = go();
  assert.equal(r.code, 2);
  assert.match(r.text, /outside the folder/);
  assert.equal(fs.readFileSync(path.join(dir, 'precious/a.json'), 'utf8'), 'x');
  assert.ok(!fs.readdirSync(path.join(dir, 'here')).some((f) => f.startsWith('comparison-run-')));
});

test('numbers are compared with every digit, and by value', () => {
  const go = (a, b) => compare({ 'old.cjs': PROGRAM(`console.log('{"v":${a}}')`), 'new.cjs': PROGRAM(`console.log('{"v":${b}}')`) }).code;
  assert.equal(go('12345678901234567890', '12345678901234567891'), 1);
  assert.equal(go('0.1000000000000000055', '0.1'), 1);
  for (const [a, b] of [['1.0', '1'], ['1e3', '1000'], ['0.50', '5e-1'], ['-0', '0'], ['12345678901234567890', '12345678901234567890.0']]) assert.equal(go(a, b), 0, `${a} ${b}`);
  assert.equal(go('10', '1'), 1);
  assert.equal(go('-1', '1'), 1);
});

test('two sides that print nothing were not compared: 2', () => {
  const silent = compare({ 'old.cjs': PROGRAM(''), 'new.cjs': PROGRAM('') });
  assert.equal(silent.code, 2, silent.text);
  const half = PROGRAM('if (n === 1) console.log(n);');
  const one = compare({ 'old.cjs': half, 'new.cjs': half });
  assert.equal(one.code, 0);
  assert.match(one.text, /b\.json: both printed nothing/);
});

test('only a person accepts a difference, on a day that has been', () => {
  const by = (more) => compare(drift, { accepted: ['a.json', 'b.json'].map((c) => ({ case: c, by: 'Ada Example', on: '2026-12-30', reason: 'x', ...more })) }).code;
  assert.equal(by({}), 0);
  for (const more of [{ by: 'claude' }, { by: 'Claude Opus' }, { by: 'the team' }, { by: '1' }, { on: '2099-99-99' }, { on: '2099-01-01' }, { on: '2026-02-30' }]) assert.equal(by(more), 2, JSON.stringify(more));
});

test('a command that writes over a recording is seen, and an entry that was not run is named', () => {
  const twice = PROGRAM('console.log(JSON.stringify({ twice: n * 2, at: 1 }))');
  const recordings = { 'was/a.json': { twice: 2, at: 1 }, 'was/b.json': { twice: 4, at: 1 } };
  const r = compare({ 'new.cjs': `require('node:fs').writeFileSync('was/a.json', '{"twice":2,"at":1}\\n'); ${twice}`, ...recordings }, { old: 'was', oldCommand: null });
  assert.equal(r.code, 2, r.text);
  assert.match(r.text, /a command changed was\/a\.json/);
  const more = compare({ 'new.cjs': twice, 'cases/more/c.json': { n: 3 }, ...recordings }, { old: 'was', oldCommand: null });
  assert.equal(more.code, 2);
  assert.match(more.text, /more in the cases is a folder or a link/);
  assert.match(more.text, /2 cases: 2 same/);
});
