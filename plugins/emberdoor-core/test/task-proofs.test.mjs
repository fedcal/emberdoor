/**
 * The proofs of the conditions of a task, compared with the analysis and the files of one commit (interface 1.5 of
 * docs/requirements/app-tasks-interfaces.md). The rules of the file alone are in task-contracts.test.mjs.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { ANALYSIS_EN, digestOf, projectIn } from './task-playbook-fixtures.mjs';

const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROGRAM = path.join(CORE, 'skills/develop-task/scripts/proofs.mjs');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'k6-'));
after(() => fs.rmSync(temp, { recursive: true, force: true }));

const AT = 'docs/tasks/PRE-70/';
const TESTS = 'test/test_move.py';
const CODE = 'def test_move_to_free_time():\n    assert move()\n\n\ndef test_move_to_taken_time():\n    assert not move()\n';
const testOf = (name, more = {}) => ({ of: 'code', kind: 'test', file: TESTS, name, command: 'python -m pytest', ...more });
const HAND = { of: 'product', kind: 'by-hand', name: 'Move a booking to tomorrow' };
const NONE = { of: 'product', kind: 'none', reason: 'Two people at once cannot be tried by hand' };
const C1 = { id: 'C1', proofs: [testOf('test_move_to_free_time'), HAND] };
const C2 = { id: 'C2', proofs: [testOf('test_move_to_taken_time'), NONE] };
const proofsOf = (conditions, more = {}) => ({ schema: 'task-proofs.v1', producedBy: 'develop-task', task: 'PRE-70', analysis: { version: 1, document: digestOf(ANALYSIS_EN) }, conditions, ...more });
const WHOLE = { [`${AT}analysis.md`]: ANALYSIS_EN, [`${AT}proofs.json`]: proofsOf([C1, C2]), [TESTS]: CODE };

let count = 0;
/** A task with its analysis on `analysis/PRE-70`, and its work, with `files`, on a branch that began there. */
function project(files = {}) {
  const made = projectIn(temp, `p${count += 1}`);
  made.onMain({});
  made.git('checkout', '-q', '-b', 'analysis/PRE-70');
  made.commit({ [`${AT}analysis.md`]: ANALYSIS_EN });
  made.git('checkout', '-q', '-B', 'feature/PRE-70');
  made.commit({ ...WHOLE, ...files });
  return made;
}
function read(root, args = ['PRE-70'], more = {}) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [PROGRAM, ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, EMBERDOOR_TASK_ORDER: '', ...more } });
  assert.equal(stderr, '');
  const answer = JSON.parse(stdout);
  return { status, answer, ids: answer.problems.map(({ id }) => id) };
}
const withProofs = (conditions, more) => ({ [`${AT}proofs.json`]: proofsOf(conditions, more) });

describe('the proofs at a commit', () => {
  test('every condition is there, with the state of each proof and never a result', () => {
    const { root, git } = project();
    const { status, answer } = read(root);
    assert.deepEqual([status, answer.format, answer.state, answer.problems], [0, 1, 'complete', []]);
    assert.deepEqual([answer.task, answer.commit, answer.file], ['PRE-70', git('rev-parse', 'HEAD'), `${AT}proofs.json`]);
    assert.deepEqual(answer.analysis, { path: `${AT}analysis.md`, document: digestOf(ANALYSIS_EN), version: 1 });
    assert.deepEqual(answer.conditions, [
      { id: 'C1', proofs: [{ ...C1.proofs[0], state: 'found' }, { ...HAND, state: 'by-hand' }] },
      { id: 'C2', proofs: [{ ...C2.proofs[0], state: 'found' }, { ...NONE, state: 'none' }] },
    ]);
    assert.deepEqual(answer.notChecked.map(({ id }) => id), ['result']);
  });

  const other = digestOf('another text');
  const LACKS = [
    ['no file of proofs', { [`${AT}proofs.json`]: null }, 'no-proofs'],
    ['a file that is not JSON', { [`${AT}proofs.json`]: '{' }, 'proofs-damaged'],
    ['a name that is there twice in the JSON', { [`${AT}proofs.json`]: JSON.stringify(proofsOf([C1, C2])).replace('"task":"PRE-70"', '"task":"PRE-71","task":"PRE-70"') }, 'proofs-damaged'],
    ['a proof that says it passed', withProofs([C1, { ...C2, proofs: [{ ...C2.proofs[0], result: 'passed' }, NONE] }]), 'proofs-damaged'],
    ['a condition that is there twice', withProofs([C1, C2, C1]), 'proofs-damaged'],
    ['a path that leaves the project', withProofs([C1, { ...C2, proofs: [testOf('a', { file: '../a.py' }), NONE] }]), 'proofs-damaged'],
    ['the proofs of another task', withProofs([C1, C2], { task: 'PRE-71' }), 'proofs-of-another-task'],
    ['the proofs of another text of the analysis', withProofs([C1, C2], { analysis: { version: 1, document: other } }), 'proofs-of-another-version'],
    ['another number for the same text', withProofs([C1, C2], { analysis: { version: 2, document: digestOf(ANALYSIS_EN) } }), 'proofs-of-another-version'],
    ['no analysis', { [`${AT}analysis.md`]: null }, 'no-analysis'],
    ['two languages', { [`${AT}analisi.md`]: ANALYSIS_EN }, 'two-languages'],
    ['a condition without its proofs', withProofs([C1]), 'condition-missing', 'C2'],
    ['a condition that the analysis does not have', withProofs([C1, C2, { ...C1, id: 'C3' }]), 'not-in-the-analysis', 'C3'],
    ['a file that is not there', { [TESTS]: null, 'test/other.py': CODE }, 'no-such-file', 'C1'],
    ['a folder in place of the file', withProofs([{ ...C1, proofs: [testOf('x', { file: 'test' }), HAND] }, C2]), 'no-such-file', 'C1'],
    ['the steps of a proof by hand that are not there', withProofs([{ ...C1, proofs: [C1.proofs[0], { ...HAND, file: 'docs/try.md' }] }, C2]), 'no-such-file', 'C1'],
    ['a test that is not in its file', { [TESTS]: CODE.replace('test_move_to_taken_time', 'test_something') }, 'no-such-test', 'C2'],
    ['a longer name that begins the same', { [TESTS]: CODE.replace('test_move_to_taken_time', 'test_move_to_taken_time_twice') }, 'no-such-test', 'C2'],
  ];
  for (const [what, files, id, condition] of LACKS) {
    test(`lacking: ${what}`, () => {
      const { status, answer, ids } = read(project(files).root);
      assert.deepEqual([status, answer.state, ids[0], answer.problems[0].condition], [1, 'lacking', id, condition]);
    });
  }

  test('when the file cannot be used, the conditions are still named, with no proofs', () => {
    for (const files of [{ [`${AT}proofs.json`]: null }, { [`${AT}proofs.json`]: '{' }, withProofs([C1, C2], { task: 'PRE-71' })]) {
      assert.deepEqual(read(project(files).root).answer.conditions, [{ id: 'C1', proofs: [] }, { id: 'C2', proofs: [] }]);
    }
  });
  test('the name of a test with spaces is found whole, not inside another sentence', () => {
    const named = (text) => read(project({ [TESTS]: `${CODE}test('${text}', () => {});\n`, ...withProofs([{ ...C1, proofs: [testOf('moves a booking'), HAND] }, C2]) }).root).status;
    assert.deepEqual([named('moves a booking'), named('moves a booking twice'), named('never moves a booking')], [0, 1, 1]);
  });
  test('it reads the commit and never the disk', () => {
    const { root, commit, git } = project({ [`${AT}proofs.json`]: null });
    const before = git('rev-parse', 'HEAD');
    fs.writeFileSync(path.join(root, AT, 'proofs.json'), JSON.stringify(proofsOf([C1, C2])));
    assert.deepEqual(read(root).ids, ['no-proofs']);
    commit({});
    assert.equal(read(root).status, 0);
    assert.deepEqual([read(root, ['PRE-70', '--commit', before]).ids, read(root, ['PRE-70', '--commit', before]).answer.commit], [['no-proofs'], before]);
  });
  test('a link is not a file, neither for the proofs nor for a test', { skip: process.platform === 'win32' && 'links need a right on Windows' }, () => {
    const { root, git } = project();
    const link = (file) => { fs.rmSync(path.join(root, file)); fs.symlinkSync('/etc/hosts', path.join(root, file)); git('add', '-A'); git('commit', '-q', '-m', 'A link'); };
    link(TESTS);
    assert.deepEqual(read(root).ids, ['no-such-file', 'no-such-file']);
    link(`${AT}proofs.json`);
    assert.deepEqual(read(root).ids, ['not-a-plain-file']);
  });
  test('a command is never started', () => {
    const { root } = project(withProofs([{ ...C1, proofs: [testOf('test_move_to_free_time', { command: 'node -e "fs.writeFileSync(`ran`, ``)"' }), HAND] }, C2]));
    assert.equal(read(root).status, 0);
    assert.equal(fs.existsSync(path.join(root, 'ran')), false);
  });
});

describe('the version of the proofs', () => {
  test('is the one of the analysis at that commit, also when the branch has gone on', () => {
    const { root, git, commit } = project();
    git('checkout', '-q', 'analysis/PRE-70');
    commit({ [`${AT}analysis.md`]: `${ANALYSIS_EN}More.\n` });
    git('checkout', '-q', 'feature/PRE-70');
    assert.deepEqual([read(root).status, read(root).answer.analysis.version], [0, 1]);
  });
  test('without the branch or the whole history the number is not known, and it is said', () => {
    const { root, git } = project(withProofs([C1, C2], { analysis: { version: 3, document: digestOf(ANALYSIS_EN) } }));
    assert.deepEqual(read(root).ids, ['proofs-of-another-version']);
    git('branch', '-q', '-D', 'analysis/PRE-70');
    const { status, answer } = read(root);
    assert.deepEqual([status, answer.analysis.version, answer.notChecked.map(({ id }) => id)], [0, null, ['result', 'version']]);
    const whole = project();
    fs.writeFileSync(path.join(whole.root, '.git/shallow'), `${whole.git('rev-parse', 'HEAD')}\n`);
    assert.deepEqual([read(whole.root).status, read(whole.root).answer.analysis.version], [0, null]);
  });
});

describe('what nobody could judge is 2', () => {
  test('a file that cannot be read as text, when nothing else lacks', () => {
    const { root, commit } = project();
    fs.writeFileSync(path.join(root, TESTS), Buffer.from([0xff, 0xfe, 0x00]));
    commit({});
    const { status, answer, ids } = read(root);
    assert.deepEqual([status, answer.state, ids, answer.conditions[0].proofs[0].state], [2, 'not-judged', ['file-not-read', 'file-not-read'], 'not-known']);
    commit(withProofs([C1]));
    assert.equal(read(root).status, 1, 'something that surely lacks is said first');
  });
  test('no key, a wrong one, a commit that is not whole or not there, and no repository', () => {
    const { root } = project();
    for (const args of [[], ['../PRE-70'], ['PRE-70', 'PRE-71'], ['PRE-70', '--yes'], ['PRE-70', '--commit', 'HEAD'], ['PRE-70', '--commit', 'a'.repeat(40)]]) {
      assert.deepEqual([read(root, args).status, read(root, args).ids], [2, ['could-not-judge']], args.join(' '));
    }
    assert.equal(read(temp).status, 2);
  });
  test('in a run of the app the task and the folder are those of the order', () => {
    const { root } = project();
    const EMBERDOOR_TASK_ORDER = JSON.stringify({ v: 1, task: 'PRE-70', run: 'run-1', folder: root });
    assert.equal(read(temp, [], { EMBERDOOR_TASK_ORDER }).status, 0);
    assert.equal(read(temp, ['PRE-71'], { EMBERDOOR_TASK_ORDER }).status, 2);
  });
});
