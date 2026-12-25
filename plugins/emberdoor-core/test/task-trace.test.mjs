/** A handoff says which task it belongs to (docs/requirements/app-tasks-plan.md, slice K4). Real git worktrees; no network. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { loadSchema, validate } from '../lib/emberdoor.mjs';
import { STATE_DIRS } from '../lib/names.mjs';
import { linkedGitDir, mainCheckoutOf, noteStop, readTrace, taskOfWork, taskPlace, writeHandoff } from '../lib/task-trace.mjs';
import { execFileSync, spawn } from './bounded-spawn.mjs';
import { HANDOFF, LOCAL_KEY, UNSAFE_KEYS } from './task-contract-fixtures.mjs';

const LIB = new URL('../lib/task-trace.mjs', import.meta.url).href;
const SCHEMAS = fileURLToPath(new URL('../schemas/', import.meta.url));
const made = [];
after(() => { for (const dir of made) fs.rmSync(dir, { recursive: true, force: true }); });

const tempDir = (label) => {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), `emberdoor-trace-${label}-`)));
  made.push(dir);
  return dir;
};
const HOME = tempDir('home');
const ENV = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/i.test(k))), HOME, USERPROFILE: HOME, XDG_CONFIG_HOME: HOME };
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', env: ENV, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

/** A project with Emberdoor, and the analyses of `keys` committed on its main branch. */
function project({ keys = ['PRE-70', 'PRE-71'], state = '.emberdoor' } = {}) {
  const root = tempDir('project');
  git(root, 'init', '-q', '-b', 'main');
  for (const [k, v] of [['user.name', 'Test'], ['user.email', 'test@example.invalid'], ['maintenance.auto', 'false'], ['core.autocrlf', 'false']]) git(root, 'config', k, v);
  put(path.join(root, 'README.md'), 'x\n');
  put(path.join(root, '.gitignore'), `${state}/blackboard/\n${state}/metrics/\n`);
  if (state) put(path.join(root, state, 'config.json'), '{}\n');
  for (const key of keys) put(path.join(root, 'docs', 'tasks', key, 'analysis.md'), '# Analysis\n');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'start');
  return root;
}
function worktree(root, branch, ...rest) {
  const dir = path.join(tempDir('tree'), 'work tree');
  git(root, 'worktree', 'add', '-q', ...(branch ? ['-b', branch] : ['--detach']), dir, ...rest);
  return dir;
}
const without = (doc, ...keys) => Object.fromEntries(Object.entries(doc).filter(([k]) => !keys.includes(k)));
const WORK = without(HANDOFF, 'schema', 'task', 'round');
const placeIn = (root, key, state = '.emberdoor') => path.join(root, state, 'blackboard', 'tasks', key);
const status = (dir) => git(dir, 'status', '--porcelain', '--untracked-files=all');

describe('the task of the work in progress', () => {
  test('the branch names it, and its folder is there', () => {
    const root = project();
    assert.deepEqual(taskOfWork(worktree(root, 'PRE-70')), { key: 'PRE-70', from: 'branch' });
    assert.deepEqual(taskOfWork(worktree(root, 'analysis/PRE-71')), { key: 'PRE-71', from: 'branch' });
    git(root, 'switch', '-q', '-c', 'work/PRE-70');
    assert.equal(taskOfWork(path.join(root, 'docs')).key, 'PRE-70', 'also from a folder below, and in the main checkout');
  });

  test('nothing is taken for a key because it looks like one', () => {
    const root = project();
    for (const branch of ['PRE-72', 'PRE-70-export', 'fix-PRE-70', 'pre-71', 'release-70', 'develop']) {
      const found = taskOfWork(worktree(root, branch));
      assert.equal(found.key, null, branch);
      assert.equal(found.reason, 'no-task-on-branch', branch);
      assert.ok(found.say.includes(branch), 'the branch is named');
    }
    assert.equal(taskOfWork(root).key, null, 'the main branch');
  });

  test('two tasks in one branch name, no branch, no repository: not known, and why', () => {
    const root = project();
    assert.equal(taskOfWork(worktree(root, 'PRE-70/PRE-71')).reason, 'two-tasks');
    assert.equal(taskOfWork(worktree(root, null)).reason, 'no-branch');
    assert.equal(taskOfWork(tempDir('plain')).reason, 'no-repository');
  });

  test('the order that started the work gives the key where no branch can: a draft', () => {
    const tree = worktree(project(), null);
    assert.deepEqual(taskOfWork(tree, { ordered: LOCAL_KEY }), { key: LOCAL_KEY, from: 'order' });
    for (const key of [...UNSAFE_KEYS, 70, {}]) assert.equal(taskOfWork(tree, { ordered: key }).reason, 'not-a-key', String(key));
  });

  test('an order for one task in the branch of another is not known', () => {
    const tree = worktree(project(), 'PRE-70');
    assert.equal(taskOfWork(tree, { ordered: 'PRE-70' }).key, 'PRE-70');
    const found = taskOfWork(tree, { ordered: 'PRE-71' });
    assert.equal(found.reason, 'order-and-branch-differ');
    assert.match(found.say, /PRE-71.*PRE-70/);
  });

  test('a link in docs/tasks is not the folder of a task', { skip: process.platform === 'win32' }, () => {
    const root = project({ keys: ['PRE-71'] });
    fs.symlinkSync('PRE-71', path.join(root, 'docs', 'tasks', 'PRE-70'));
    git(root, 'switch', '-q', '-c', 'PRE-70');
    assert.equal(taskOfWork(root).key, null);
  });
});

describe('one place for one task', () => {
  test('two worktrees and the main checkout end up in one folder, and no branch gets a file', () => {
    const root = project();
    const [a, b] = [worktree(root, 'analysis/PRE-70'), worktree(root, 'PRE-70')];
    const written = [a, b].map((dir) => writeHandoff(dir, WORK));
    assert.deepEqual(written.map((w) => [w.state, w.task, w.file]), [
      ['written', 'PRE-70', '.emberdoor/blackboard/tasks/PRE-70/0001.json'],
      ['written', 'PRE-70', '.emberdoor/blackboard/tasks/PRE-70/0002.json'],
    ]);
    assert.deepEqual(fs.readdirSync(placeIn(root, 'PRE-70')).sort(), ['0001.json', '0002.json']);
    assert.deepEqual([root, a, b].map(status), ['', '', ''], 'a checkout that must not change has not changed');
    assert.deepEqual([root, a, b].map((dir) => taskPlace(dir, 'PRE-70').folder), Array(3).fill(placeIn(root, 'PRE-70')));
  });

  test('a project under an earlier name of the product keeps its folder', () => {
    const root = project({ state: STATE_DIRS[0] });
    assert.equal(writeHandoff(worktree(root, 'PRE-70'), WORK).file, `${STATE_DIRS[0]}/blackboard/tasks/PRE-70/0001.json`);
    assert.equal(fs.existsSync(path.join(root, '.emberdoor')), false);
  });

  test('a project that never ran init gets no folder', () => {
    const root = project({ state: '' });
    const answer = writeHandoff(worktree(root, 'PRE-70'), WORK);
    assert.equal(answer.reason, 'not-initialised');
    assert.equal(fs.existsSync(path.join(root, '.emberdoor')), false);
  });

  test('a worktree that git itself does not know leads nowhere', () => {
    const root = project();
    const stranger = tempDir('stranger');
    fs.cpSync(path.join(root, 'docs'), path.join(stranger, 'docs'), { recursive: true });
    fs.copyFileSync(path.join(worktree(root, 'PRE-70'), '.git'), path.join(stranger, '.git'));
    assert.equal(writeHandoff(stranger, WORK).reason, 'checkout-not-known');
    assert.equal(fs.existsSync(placeIn(root, 'PRE-70')), false);
  });

  test('one key spelled in two ways would be one folder on some disks: not known', () => {
    const root = project();
    writeHandoff(worktree(root, 'PRE-70'), WORK);
    assert.equal(writeHandoff(worktree(root, null), WORK, { ordered: 'pre-70' }).reason, 'other-spelling');
  });
});

describe('a project with both state folders is written in one and read in both', () => {
  const [OLD, NEW] = STATE_DIRS;
  for (const [what, file, main, other] of [['both have settings', 'config.json', NEW, OLD], ['only the older has settings', 'notes.txt', OLD, NEW]]) {
    test(what, () => {
      const root = project({ state: OLD });
      put(path.join(root, NEW, file), '{}\n');
      const tree = worktree(root, 'PRE-70');
      const there = placeIn(root, 'PRE-70', other);
      for (const round of [1, 2]) put(path.join(there, `000${round}.json`), JSON.stringify({ ...HANDOFF, round }));
      put(path.join(there, 'stops.jsonl'), '{"gate":"protected-path","what":"Write"}\n{ broken\n');
      noteStop(tree, { gate: 'protected-path', what: 'Write' });
      const answer = writeHandoff(tree, WORK);
      assert.deepEqual([answer.file, answer.round], [`${main}/blackboard/tasks/PRE-70/0001.json`, 3]);
      const trace = readTrace(tree, 'PRE-70');
      assert.deepEqual(trace.handoffs.map((h) => h.file), [...[1, 2].map((n) => `${other}/blackboard/tasks/PRE-70/000${n}.json`), answer.file]);
      assert.deepEqual([trace.folder, trace.counts, trace.unreadLines], [path.posix.dirname(answer.file), [{ gate: 'protected-path', what: 'Write', times: 2 }], 1]);
      assert.deepEqual(fs.readdirSync(there).sort(), ['0001.json', '0002.json', 'stops.jsonl']);
      fs.rmSync(there, { recursive: true });
      put(there, 'a file in the place of the folder');
      assert.equal(readTrace(tree, 'PRE-70').state, 'not-read', 'never a part of it without a word');
      assert.deepEqual([writeHandoff(tree, WORK)].map((a) => [a.state, a.round, a.notes.length]), [['written', null, 1]]);
    });
  }
  test('two names of one folder are read once', { skip: process.platform === 'win32' }, () => {
    const root = project({ state: OLD });
    fs.symlinkSync(OLD, path.join(root, NEW));
    assert.deepEqual([1, 2].map(() => writeHandoff(worktree(root, `w${made.length}/PRE-70`), WORK).round), [1, 2]);
    assert.equal(readTrace(root, 'PRE-70').handoffs.length, 2);
  });
});

describe('the paths that git writes, on each system', () => {
  const cases = [
    ['Windows, slashes', path.win32, 'D:\\w\\pre-70', 'gitdir: C:/Users/Ada/orders/.git/worktrees/pre-70\r\n', 'C:\\Users\\Ada\\orders\\.git\\worktrees\\pre-70', 'C:\\Users\\Ada\\orders'],
    ['Windows, backslashes', path.win32, 'D:\\w\\pre-70', 'gitdir: C:\\Users\\Ada B\\orders\\.git\\worktrees\\x', 'C:\\Users\\Ada B\\orders\\.git\\worktrees\\x', 'C:\\Users\\Ada B\\orders'],
    ['Windows, a share', path.win32, 'D:\\w', 'gitdir: //server/share/orders/.git/worktrees/x\n', '\\\\server\\share\\orders\\.git\\worktrees\\x', '\\\\server\\share\\orders'],
    ['macOS', path.posix, '/private/tmp/w', 'gitdir: /Users/ada/my orders/.git/worktrees/x\n', '/Users/ada/my orders/.git/worktrees/x', '/Users/ada/my orders'],
    ['Linux, relative', path.posix, '/home/ada/w/x', 'gitdir: ../../orders/.git/worktrees/x\n', '/home/ada/orders/.git/worktrees/x', '/home/ada/orders'],
  ];
  for (const [what, p, dir, text, own, main] of cases) {
    test(what, () => {
      assert.equal(linkedGitDir(text, dir, p), own);
      assert.equal(mainCheckoutOf(own, '../..\n', p), main);
      assert.equal(mainCheckoutOf(own, '../..\r\n', p), main);
    });
  }
  test('what is not a worktree of a plain checkout has no main one', () => {
    assert.equal(linkedGitDir('something else', '/w', path.posix), null);
    assert.equal(mainCheckoutOf('/srv/orders.git/worktrees/x', '../..', path.posix), null, 'a bare repository has no files');
    assert.equal(mainCheckoutOf('/w/.git/worktrees/x', '/home/ada/other/.git', path.posix), null, 'it names another repository');
    assert.equal(mainCheckoutOf('C:\\w\\.git\\worktrees\\x', 'D:\\other\\.git', path.win32), null);
  });
});

describe('what is written', () => {
  test('a handoff.v3 with the task and the round, which the contract accepts', () => {
    const root = project();
    const answer = writeHandoff(worktree(root, 'PRE-70'), WORK);
    const doc = read(path.join(root, answer.file));
    assert.deepEqual(doc, { ...WORK, schema: 'handoff.v3', task: 'PRE-70', round: 1 });
    assert.deepEqual(validate(loadSchema('handoff.v3', SCHEMAS).schema, doc), []);
    assert.deepEqual(answer.notes, []);
  });

  test('each round is kept: a second one never replaces the first, also with the same words', () => {
    const root = project();
    const tree = worktree(root, 'PRE-70');
    const rounds = [WORK, { ...WORK, to: ['somebody-else'] }, WORK, { ...WORK, producedBy: 'other-agent' }, WORK].map((w) => writeHandoff(tree, w).round);
    assert.deepEqual(rounds, [1, 1, 2, 1, 3]);
    assert.equal(fs.readdirSync(placeIn(root, 'PRE-70')).length, 5);
  });

  test('a task, a run or a round that the writer typed is not the source, and the answer says so', () => {
    const root = project();
    const tree = worktree(root, 'PRE-70');
    const typed = { ...WORK, task: 'PRE-71', run: 'typed', round: 9 };
    const [ordered, plain] = [writeHandoff(tree, typed, { run: 'run-1' }), writeHandoff(tree, typed)];
    const kept = { ...WORK, schema: 'handoff.v3', task: 'PRE-70' };
    assert.deepEqual([ordered, plain].map((a) => read(path.join(root, a.file))), [{ ...kept, run: 'run-1', round: 1 }, { ...kept, round: 2 }]);
    for (const [i, form] of [/PRE-71.*PRE-70/, /typed.*run-1/, /round 9.*round 1/].entries()) assert.match(ordered.notes[i], form);
    assert.match(plain.notes[1], /typed.*none was written/);
    assert.equal(fs.existsSync(placeIn(root, 'PRE-71')), false);
    for (const run of ['', 7, {}]) assert.equal(writeHandoff(tree, WORK, { run }).reason, 'not-a-run');
    assert.deepEqual(readTrace(tree, 'PRE-70').stops, [], 'a wrong order is not a fault of the writer');
  });

  test('without a known task nothing is written, whatever the writer typed', () => {
    const root = project();
    const answer = writeHandoff(worktree(root, 'develop'), HANDOFF);
    assert.deepEqual([answer.state, answer.reason], ['not-known', 'no-task-on-branch']);
    assert.match(answer.next, /handoff\.v2/);
    assert.equal(fs.existsSync(path.join(root, '.emberdoor', 'blackboard')), false);
  });

  test('when an earlier file cannot be read the round is not known: it is left out, and said', () => {
    const root = project();
    const tree = worktree(root, 'PRE-70');
    writeHandoff(tree, WORK);
    put(path.join(placeIn(root, 'PRE-70'), '0002.json'), '{ "schema": ');
    const answer = writeHandoff(tree, WORK);
    assert.deepEqual([answer.state, answer.round, path.basename(answer.file)], ['written', null, '0003.json']);
    assert.equal(Object.hasOwn(read(path.join(root, answer.file)), 'round'), false);
    assert.match(answer.notes[0], /0002\.json/);
  });

  test('a disk without hard links keeps each round too', (t) => {
    const root = project();
    const tree = worktree(root, 'PRE-70');
    t.mock.method(fs, 'linkSync', () => { throw Object.assign(new Error('no links here'), { code: 'ENOTSUP' }); });
    assert.deepEqual([1, 2, 3].map(() => writeHandoff(tree, WORK).round), [1, 2, 3]);
    assert.deepEqual(fs.readdirSync(placeIn(root, 'PRE-70')).sort(), ['0001.json', '0002.json', '0003.json']);
  });

  test('many writers at once: every document is kept', async () => {
    const root = project();
    const tree = worktree(root, 'PRE-70');
    const code = `import { writeHandoff } from ${JSON.stringify(LIB)}; const [dir, doc] = JSON.parse(process.argv[1]);
      for (let i = 0; i < 20; i += 1) if (writeHandoff(dir, doc).state !== 'written') process.exitCode = 1;`;
    const writers = ['a', 'b', 'c', 'd', 'e', 'f'];
    const codes = await Promise.all(writers.map((by) => new Promise((resolve) => {
      spawn(process.execPath, ['--input-type=module', '-e', code, JSON.stringify([tree, { ...WORK, producedBy: by }])], { env: ENV, stdio: 'ignore' }).on('exit', resolve);
    })));
    assert.deepEqual(codes, writers.map(() => 0));
    const { handoffs } = readTrace(tree, 'PRE-70');
    assert.equal(handoffs.filter((h) => h.valid).length, 120);
    const rounds = Array.from({ length: 20 }, (_, i) => i + 1);
    for (const by of writers) assert.deepEqual(handoffs.filter((h) => h.handoff.producedBy === by).map((h) => h.handoff.round), rounds, `${by}: a file half written by another is not a broken one`);
    assert.equal(fs.readdirSync(placeIn(root, 'PRE-70')).length, 120, 'nothing else is left behind');
  });
});

describe('a rejected handoff is on record', () => {
  test('the contract refuses it: nothing is delivered, and why and what is next are kept', () => {
    const root = project();
    const tree = worktree(root, 'PRE-70');
    const answer = writeHandoff(tree, without(WORK, 'to'), { now: new Date('2026-12-25T10:00:00.123Z') });
    assert.deepEqual([answer.state, answer.gate, answer.recorded], ['rejected', 'handoff-contract', true]);
    assert.deepEqual(answer.why, ['#: missing required property "to"']);
    assert.ok(answer.next);
    const trace = readTrace(tree, 'PRE-70');
    assert.deepEqual(trace.handoffs, []);
    assert.deepEqual(trace.stops, [{ at: '2026-12-25T10:00:00Z', gate: 'handoff-contract', what: 'handoff', by: 'test-agent', wave: 'development', why: answer.why }]);
    assert.equal(writeHandoff(tree, WORK).round, 1, 'what was never delivered is not a round');
  });

  test('what is not an object is refused in the same way', () => {
    const tree = worktree(project(), 'PRE-70');
    for (const doc of [null, 'text', [WORK], 7]) assert.equal(writeHandoff(tree, doc).state, 'rejected');
    assert.equal(readTrace(tree, 'PRE-70').stops.length, 4);
  });

  test('a credential is refused, and is in no file and no answer', () => {
    const root = project();
    const tree = worktree(root, 'PRE-70');
    const token = `ghp_${'a1B2'.repeat(9)}`;
    const answer = writeHandoff(tree, { ...WORK, wave: token, summary: `Use ${token}`, [token]: 1 });
    assert.deepEqual([answer.state, answer.gate], ['rejected', 'secret:github-token']);
    const files = fs.readdirSync(path.join(root, '.emberdoor'), { recursive: true, withFileTypes: true }).filter((e) => e.isFile());
    const texts = files.map((e) => fs.readFileSync(path.join(e.parentPath ?? e.path, e.name), 'utf8'));
    for (const text of [JSON.stringify(answer), ...texts]) assert.equal(text.includes(token), false);
    for (const field of ['task', 'run']) assert.equal(JSON.stringify(writeHandoff(tree, { ...WORK, [field]: token })).includes(token), false, `typed as ${field}`);
  });

  test('a link in the way is refused and never followed', { skip: process.platform === 'win32' }, () => {
    const root = project();
    const outside = tempDir('outside');
    fs.mkdirSync(path.dirname(placeIn(root, 'PRE-70')), { recursive: true });
    fs.symlinkSync(outside, placeIn(root, 'PRE-70'));
    const answer = writeHandoff(worktree(root, 'PRE-70'), WORK);
    assert.deepEqual([answer.state, answer.gate, answer.recorded], ['rejected', 'handoff-link', false]);
    assert.match(answer.why[0], /is a link/);
    assert.deepEqual(fs.readdirSync(outside), []);
    assert.equal(readTrace(root, 'PRE-70').state, 'not-read');
  });
});

describe('what a gate stopped, by task', () => {
  test('counted for each task by gate and by what it stopped, from every worktree', () => {
    const root = project();
    const [a, b, other] = [worktree(root, 'PRE-70'), worktree(root, 'analysis/PRE-70'), worktree(root, 'PRE-71')];
    noteStop(a, { gate: 'protected-path', what: 'Write' });
    noteStop(b, { gate: 'protected-path', what: 'Write' });
    noteStop(b, { gate: 'protected-path', what: 'Bash' });
    noteStop(other, { gate: 'git-push-force', what: 'Bash' });
    writeHandoff(a, without(WORK, 'to'));
    assert.deepEqual(readTrace(a, 'PRE-70').counts, [
      { gate: 'handoff-contract', what: 'handoff', times: 1 },
      { gate: 'protected-path', what: 'Bash', times: 1 },
      { gate: 'protected-path', what: 'Write', times: 2 },
    ]);
    assert.deepEqual(readTrace(root, 'PRE-71').counts, [{ gate: 'git-push-force', what: 'Bash', times: 1 }]);
  });

  test('a stop outside any task is not counted under one', () => {
    const root = project();
    assert.deepEqual(noteStop(root, { gate: 'protected-path', what: 'Write' }).state, 'not-known');
    assert.equal(fs.existsSync(path.join(root, '.emberdoor', 'blackboard')), false);
  });

  test('only the names of gates and tools are kept, and a line that is not one is said', () => {
    const root = project();
    const tree = worktree(root, 'PRE-70');
    noteStop(tree, { gate: 'a gate of ada@example.com', what: '/Users/ada/orders' });
    fs.appendFileSync(path.join(placeIn(root, 'PRE-70'), 'stops.jsonl'), 'null\n{ broken\n');
    const trace = readTrace(tree, 'PRE-70');
    assert.deepEqual(trace.counts, [{ gate: 'other', what: 'other', times: 1 }]);
    assert.equal(trace.unreadLines, 2);
  });
});

describe('reading', () => {
  test('v1 and v2 stay readable beside v3, and what fails its contract is named', () => {
    const root = project();
    const folder = placeIn(root, 'PRE-70');
    const v2 = { ...WORK, schema: 'handoff.v2' };
    put(path.join(folder, '0001.json'), JSON.stringify({ ...without(WORK, 'to'), status: 'complete', artifacts: [{ path: 'a.md', schema: 'adr.v1' }], schema: 'handoff.v1' }));
    put(path.join(folder, '0002.json'), JSON.stringify(v2));
    put(path.join(folder, '0003.json'), JSON.stringify({ ...v2, status: 'done' }));
    put(path.join(folder, '0004.json'), JSON.stringify({ schema: 'finding.v1' }));
    put(path.join(folder, 'notes.txt'), 'x');
    const { state, handoffs } = readTrace(root, 'PRE-70');
    assert.equal(state, 'read');
    assert.deepEqual(handoffs.map((h) => [path.posix.basename(h.file), h.valid]), [['0001.json', true], ['0002.json', true], ['0003.json', false], ['0004.json', false]]);
    assert.deepEqual(handoffs[1].handoff, v2);
    assert.match(handoffs[2].why[0], /#\/status/);
    assert.match(handoffs[3].why[0], /not a handoff/);
  });

  test('a handoff.v3 that names no task, or another than its folder, is not valid', () => {
    const root = project();
    for (const [name, doc] of [['0001', HANDOFF], ['0002', { ...HANDOFF, task: 'PRE-71' }], ['0003', without(HANDOFF, 'task')]]) put(path.join(placeIn(root, 'PRE-70'), `${name}.json`), JSON.stringify(doc));
    const { handoffs } = readTrace(root, 'PRE-70');
    assert.deepEqual(handoffs.map((h) => h.valid), [true, false, false]);
    for (const h of handoffs.slice(1)) assert.match(h.why[0], /#\/task: .*PRE-70/);
  });

  test('a file that is a link is not a handoff',{ skip: process.platform === 'win32' }, () => {
    const root = project();
    const outside = path.join(tempDir('outside'), 'x.json');
    put(outside, JSON.stringify({ ...HANDOFF }));
    put(path.join(placeIn(root, 'PRE-70'), 'keep'), '');
    fs.symlinkSync(outside, path.join(placeIn(root, 'PRE-70'), '0001.json'));
    const [one] = readTrace(root, 'PRE-70').handoffs;
    assert.deepEqual([one.valid, one.handoff], [false, null]);
  });

  test('nothing yet is not the same as could not look', () => {
    const root = project();
    assert.deepEqual(readTrace(root, 'PRE-70'), { state: 'read', folder: '.emberdoor/blackboard/tasks/PRE-70', handoffs: [], stops: [], counts: [], unreadLines: 0 });
    assert.equal(readTrace(tempDir('plain'), 'PRE-70').state, 'not-read');
    assert.equal(readTrace(root, '../PRE-70').reason, 'not-a-key');
  });
});
