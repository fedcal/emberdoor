/** The `disciplines` setting, its two warnings and the doctor matrix (ROADMAP M93, D63, D64), through the real hook and CLI. */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeRoot } from './shell-corpus.mjs';
import { configIssues } from '../lib/emberdoor.mjs';
import { designHash } from '../lib/design-approval.mjs';
import { failedFixes, linesTouched } from '../lib/disciplines.mjs';
import { strictestDisciplines } from '../lib/discipline-setting.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const HOOK = path.join(CORE, 'hooks', 'guard-write.mjs');
const CLI = path.join(CORE, 'bin', 'emberdoor.mjs');
const RECORD_CHECK = path.join(CORE, '..', 'emberdoor-workflow', 'scripts', 'record-check.mjs');
const made = [];
after(() => { for (const r of made) fs.rmSync(r, { recursive: true, force: true }); });
const project = (config = {}) => { const root = makeRoot({ config }); made.push(root); return root; };
const text = (n) => Array.from({ length: n }, (_, i) => `const a${i} = ${i};`).join('\n');
function write(root, file, { lines = 5, session = 's1', transcript, ...more } = {}) {
  const input = { session_id: session, cwd: root, hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: path.join(root, file), content: text(lines) }, transcript_path: transcript, ...more };
  const r = spawnSync(process.execPath, [HOOK], { input: JSON.stringify(input), encoding: 'utf8', cwd: root });
  assert.equal(r.status, 0, r.stderr);
  const out = r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput : {};
  return { decision: out.permissionDecision ?? 'none', said: out.additionalContext ?? '' };
}
const DESIGN = { schema: 'design.v1', producedBy: 'shape-change', intent: 'Caffè\r\nset', why: 'w', size: 'full', goals: ['g'], approaches: [{ name: 'a', tradeoffs: 't', chosen: true }, { name: 'b', tradeoffs: 't', chosen: false }] };
const approved = (more = {}) => ({ ...DESIGN, approval: { by: 'owner', at: '2026-12-31', contentHash: designHash(DESIGN), ...more } });
function record(root, doc, name = 'shape-change') {
  const dir = path.join(root, '.emberdoor', 'blackboard', 'w1');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify(doc));
  return path.join(dir, `${name}.json`);
}

describe('design', () => {
  test('a source change above the small size and with no approved design: warned, not denied, once', () => {
    const root = project();
    const first = write(root, 'src/a.js', { lines: 61 });
    assert.equal(first.decision, 'none');
    assert.match(first.said, /discipline `design`[\s\S]*no approved `design\.v1`/);
    assert.equal(write(root, 'src/b.js', { lines: 61 }).said, '', 'said once');
    assert.match(write(root, 'src/c.js', { lines: 61, session: 's2' }).said, /`design`/, 'another session is told');
  });
  test('below the threshold: not warned, and the session adds up', () => {
    const root = project();
    assert.equal(write(root, 'src/a.js').said, '');
    assert.equal(write(root, 'src/b.js').said, '');
    assert.match(write(root, 'src/c.js').said, /`design`/, 'the third file');
  });
  test('the threshold is data, and only the solo scale has it', () => {
    assert.match(write(project({ disciplines: { smallChange: { files: 0 } } }), 'src/a.js').said, /`design`/);
    assert.equal(write(project({ disciplines: { smallChange: { lines: 900 } } }), 'src/a.js', { lines: 300 }).said, '');
    assert.match(write(project({ scale: 'sme' }), 'src/a.js', { lines: 1 }).said, /`design`/);
  });
  test('an approved design is enough; a draft, a changed one and one for another branch are not', () => {
    for (const [doc, warned] of [[approved(), false], [{ ...approved(), draft: true }, true], [{ ...approved(), intent: 'other' }, true], [approved({ branch: 'elsewhere' }), true], [DESIGN, true]]) {
      const root = project();
      record(root, doc);
      assert.equal(/`design`/.test(write(root, 'src/a.js', { lines: 99 }).said), warned, JSON.stringify(doc.approval));
    }
    const root = project();
    fs.rmSync(path.join(root, '.git'), { recursive: true, force: true });
    execFileSync('git', ['init', '-q', '-b', 'feat/x'], { cwd: root });
    record(root, approved({ branch: 'feat/x' }));
    assert.equal(write(root, 'src/a.js', { lines: 99 }).said, '');
  });
  test('off, enforcement off, tests, documents and configuration say nothing', () => {
    assert.equal(write(project({ disciplines: { design: 'off' } }), 'src/a.js', { lines: 99 }).said, '');
    assert.equal(write(project({ enforcement: 'off' }), 'src/a.js', { lines: 99 }).said, '');
    for (const f of ['test/a.test.js', 'README.md', 'data/x.json']) assert.equal(write(project(), f, { lines: 99 }).said, '', f);
  });
  test('the hash is the one of record-check.mjs', () => {
    const file = record(project(), DESIGN);
    assert.equal(execFileSync(process.execPath, [RECORD_CHECK, '--hash', file], { encoding: 'utf8' }).trim(), designHash(DESIGN));
  });
});

describe('debug', () => {
  const debug = (failed, more = {}) => ({ schema: 'debug.v1', producedBy: 'x', symptom: 's', reproduction: { command: 'c', observed: 'o' }, hypotheses: [{ statement: 'h', experiment: 'e', result: 'open' }], fixAttempts: Array.from({ length: failed }, () => ({ change: 'c', outcome: 'failed' })), status: 'investigating', ...more });
  test('the fourth fix after three failed ones is warned and not stopped, and names the record', () => {
    const root = project({ disciplines: { design: 'off' } });
    record(root, debug(2), 'debug');
    assert.equal(write(root, 'src/a.js').said, '');
    record(root, debug(3), 'debug');
    const r = write(root, 'src/a.js');
    assert.equal(r.decision, 'none');
    assert.match(r.said, /3 fixes in a row failed[\s\S]*number 4[\s\S]*w1\/debug\.json` has 1 hypothesis;/);
  });
  test('of two projects that set different numbers, the lower one holds', () => {
    const at = (n) => ({ disciplines: { failedFixes: n, smallChange: { files: n, lines: n } } });
    for (const pair of [[at(5), at(2)], [at(2), at(5)]]) {
      const joined = strictestDisciplines(pair);
      assert.deepEqual([joined.failedFixes, joined.smallChange], [2, { files: 2, lines: 2 }]);
    }
  });
  test('a closed record, a fix that passed since, and `off` say nothing', () => {
    for (const [doc, set] of [[debug(4, { status: 'fixed' }), {}], [debug(3, { fixAttempts: [...debug(3).fixAttempts, { change: 'c', outcome: 'passed' }] }), {}], [debug(5), { debug: 'off' }]]) {
      const root = project({ disciplines: { design: 'off', ...set } });
      record(root, doc, 'debug');
      assert.equal(write(root, 'src/a.js').said, '');
    }
  });
  test('without a record, it is read from the turn: three edits after which the same test still fails', () => {
    const root = project({ disciplines: { design: 'off' } });
    fs.writeFileSync(path.join(root, 'package.json'), '{"scripts":{"test":"node --test"}}');
    const rows = [{ type: 'user', uuid: 'u', message: { role: 'user', content: 'fix it' } }];
    let id = 0;
    const call = (name, input, content, isError) => {
      id += 1;
      rows.push({ type: 'assistant', cwd: root, message: { role: 'assistant', content: [{ type: 'tool_use', id: `t${id}`, name, input }] } });
      rows.push({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: `t${id}`, content, is_error: isError }] } });
    };
    const fail = () => call('Bash', { command: 'node --test' }, 'Exit code 1\n✖ adds (1ms)\nℹ tests 1\nℹ pass 0\nℹ fail 1', true);
    const edit = () => call('Edit', { file_path: path.join(root, 'src/a.js'), old_string: 'a', new_string: 'b' }, 'ok', false);
    const save = () => { const f = path.join(root, 't.jsonl'); fs.writeFileSync(f, `${rows.map((r) => JSON.stringify(r)).join('\n')}\n`); return f; };
    fail(); edit(); fail(); edit(); fail();
    assert.equal(write(root, 'src/a.js', { transcript: save() }).said, '');
    edit(); fail();
    assert.match(write(root, 'src/a.js', { transcript: save() }).said, /3 fixes in a row failed[\s\S]*write a `debug\.v1` with at least one hypothesis/);
  });
  test('a different failure, or a pass, starts the count again', () => {
    const run = (ids) => ({ type: 'run', kind: 'test', command: 'node --test', exitCode: 1, failed: ids });
    const fix = { type: 'edit', file: 'src/a.js' };
    assert.equal(failedFixes([run(['a']), fix, run(['a']), fix, run(['a'])]), 2);
    assert.equal(failedFixes([run(['a']), fix, run(['a']), fix, run(['b'])]), 0);
    assert.equal(failedFixes([run(['a']), run(['a']), { type: 'edit', file: 'test/a.test.js' }, run(['a'])]), 0, 'no source edit, no fix');
    assert.equal(failedFixes([run(['a']), fix, run(['a']), fix, { type: 'run', kind: 'test', command: 'node --test', exitCode: 0 }]), 0);
  });
});

describe('the setting', () => {
  test('`gate`, a sub-key nobody reads and a wrong number are reported, and the default holds', () => {
    for (const value of [{ design: 'gate' }, { debug: 'gate' }, { tdd: 'gate' }, { desing: 'warn' }, { failedFixes: 0 }, { smallChange: { files: -1 } }, 'warn']) {
      const issues = configIssues(project({ disciplines: value }));
      assert.ok(issues.some((i) => /"disciplines" must be [\s\S]*"gate" is not accepted: a discipline advises/.test(i)), `${JSON.stringify(value)}: ${issues}`);
    }
    assert.ok(configIssues(project({ tdd: { level: 'gate' } })).some((i) => /"gate" is not accepted/.test(i)));
  });
  test('doctor prints discipline, level, key and layer', () => {
    const root = project({ disciplines: { design: 'off' } });
    fs.writeFileSync(path.join(root, '.emberdoor', 'config.local.json'), JSON.stringify({ disciplines: { debug: 'off' } }));
    const doctor = () => spawnSync(process.execPath, [CLI, 'doctor'], { cwd: root, encoding: 'utf8' }).stdout;
    const out = doctor();
    assert.match(out, /discipline +level +key +layer/);
    assert.match(out, /design +off +disciplines\.design +team/);
    assert.match(out, /tests first +warn +tdd\.level +default/);
    assert.match(out, /debug +off +disciplines\.debug +local/);
    assert.match(out, /completion +gate +verifyOnStop +default/);
    fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify({ disciplines: { rooting: 'on' } }));
    assert.match(doctor(), /"disciplines" must be/);
  });
  test('lines touched: the longer side of an edit, the whole of a write, the sum of a batch', () => {
    assert.equal(linesTouched({ old_string: 'a\nb\nc', new_string: 'a' }), 3);
    assert.equal(linesTouched({ content: 'a\nb\n' }), 2);
    assert.equal(linesTouched({ edits: [{ old_string: 'a', new_string: 'a\nb' }, { old_string: 'c', new_string: '' }] }), 3);
  });
});
