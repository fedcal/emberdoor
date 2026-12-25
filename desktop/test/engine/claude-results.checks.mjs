/** What a phase delivered, against a real repository with a worktree and the real program of the plugin that reads the handoffs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmod, mkdir, mkdtemp, readFile, realpath, rename, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as files from '../../src/computer/files.mjs';
import { createBranch } from '../../src/computer/engine/claude/branch.mjs';
import { createHandoffs } from '../../src/computer/engine/claude/handoffs.mjs';
import { createResults } from '../../src/computer/engine/claude/results.mjs';
import { createTrace } from '../../src/computer/engine/claude/trace.mjs';
import { HERE, inKernel } from '../repository.mjs';
import { createBench, result, until } from './claude-bench.mjs';

const KERNEL = path.resolve(fileURLToPath(inKernel('')));
const STATE = HERE.folder;
const RUN = '5f7f3a52-9f0f-4a44-8a7b-0c4d2f6f1b11';
const EARLIER = '1c9a5a5e-3a3c-4f0e-9f57-2f8f5d6c7b22';
const TASK = 'jira:example.atlassian.net/PRE#PRE-70';
const DOCUMENT = 'docs/tasks/PRE-70/analysis.md';
const withLinks = { skip: process.platform === 'win32' && 'a link needs a right that the test does not have' };

async function put(file, text) { await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, text); }

/** A project with a task, the worktree of the task, and what reads them. */
async function createProject(t) {
  const home = await realpath(await mkdtemp(path.join(os.tmpdir(), 'engine-results-')));
  t.after(() => rm(home, { recursive: true, force: true, maxRetries: 5 }));
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name))), HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: home };
  const [main, folder] = [path.join(home, 'orders'), path.join(home, 'orders pre-70')];
  const git = (at, ...args) => execFileSync('git', args, { cwd: at, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  await mkdir(main);
  git(main, 'init', '-q', '-b', 'main');
  for (const [name, value] of [['user.name', 'Test'], ['user.email', 'test@example.invalid'], ['maintenance.auto', 'false'], ['core.autocrlf', 'false']]) git(main, 'config', name, value);
  await put(path.join(main, '.gitignore'), `${STATE}/blackboard/\n${STATE}/metrics/\nignored/\n`);
  await put(path.join(main, STATE, 'config.json'), '{}\n');
  await put(path.join(main, DOCUMENT), '# Analysis\n');
  await put(path.join(main, 'src', 'a.txt'), 'one\n');
  git(main, 'add', '-A');
  git(main, 'commit', '-q', '-m', 'start');
  git(main, 'worktree', 'add', '-q', '-b', 'PRE-70', folder);
  const list = [{ id: `${HERE.plugin}@${HERE.marketplace}`, version: '0.3.6', scope: 'user', enabled: true, installPath: KERNEL }];
  const run = async (_program, args) => ({ code: 0, reason: null, stdout: args[0] === '--version' ? process.versions.node : JSON.stringify(list) });
  const machine = { env, searchPath: `${path.dirname(process.execPath)}${path.delimiter}${process.env.PATH}`, platform: process.platform, home, run, pluginsDirectory: path.dirname(KERNEL), files: { ...files, isFile: async (file) => (path.basename(file).startsWith('claude') ? true : files.isFile(file)) } };
  const describe = async () => machine;
  const branch = createBranch({ describe });
  const readerFor = createTrace({ describe, mainOf: branch.mainOf });
  const place = path.join(main, STATE, 'blackboard', 'tasks', 'PRE-70');
  return {
    home, main, folder, place, readerFor, git: (...args) => git(folder, ...args), put: (name, text) => put(path.join(folder, name), text),
    results: createResults({ branch, readerFor }), branch,
    order: (phase) => ({ taskId: TASK, phase, folder, team: [], materials: [], approval: null, resume: null, limitUsd: null }),
    hand: (number, more = {}) => put(path.join(place, `000${number}.json`), JSON.stringify({ schema: 'handoff.v3', producedBy: 'emberdoor-dev:spring-engineer', to: ['next'], wave: 'one', status: 'complete', artifacts: [{ path: 'src/a.txt' }], summary: 'Done.', task: 'PRE-70', run: RUN, ...more })),
    commit: (text) => { git(folder, 'add', '-A'); git(folder, 'commit', '-q', '-m', text); },
  };
}
const ANALYSIS = { artifacts: [{ path: DOCUMENT }] };

test('the same handoff before and after is missing, and a second one with the same words is new', async (t) => {
  const { results, order, hand } = await createProject(t);
  await hand(1);
  const before = await results.resultsNow(order('checks'));
  assert.equal(await results.resultsNow(order('checks')), before);
  assert.equal(await results.delivered(order('checks'), before, RUN), 'missing');
  await hand(2);
  assert.notEqual(await results.resultsNow(order('checks')), before);
  assert.equal(await results.delivered(order('checks'), before, RUN), 'passed');
});

test('a new handoff that names another run, or none, is missing in every phase', async (t) => {
  const { results, order, hand, commit, ...project } = await createProject(t);
  const PHASES = ['draft', 'analysis', 'analysis-changes', 'tests', 'code', 'documents', 'checks', 'changes', 'prepare-release'];
  const before = await results.resultsNow(order('code'));
  await project.put('src/a.txt', 'two\n');
  await project.put(DOCUMENT, '# Analysis\nmore\n');
  commit('the work');
  const artifacts = [{ path: 'src/a.txt' }, { path: DOCUMENT }];
  await hand(1, { run: EARLIER, artifacts });
  await hand(2, { run: undefined, artifacts });
  for (const phase of PHASES) assert.equal(await results.delivered(order(phase), before, RUN), 'missing', phase);
  await hand(3, { artifacts });
  for (const phase of PHASES) assert.equal(await results.delivered(order(phase), before, RUN), 'passed', phase);
  // The last one that names the run counts, also when one of another run comes later.
  await hand(4, { run: EARLIER, status: 'blocked' });
  assert.equal(await results.delivered(order('checks'), before, RUN), 'passed');
  await hand(5, { status: 'in-progress' });
  assert.equal(await results.delivered(order('checks'), before, RUN), 'missing');
  await hand(6, { status: 'blocked', blockedBy: ['the key'] });
  for (const phase of PHASES) assert.equal(await results.delivered(order(phase), before, RUN), 'blocked', phase);
});

test('what the handoff names has to be there, new, and for a phase that commits in the commit', async (t) => {
  const { results, order, hand, commit, ...project } = await createProject(t);
  const before = await results.resultsNow(order('code'));
  const said = async (phase, more) => { await hand(1, more); return results.delivered(order(phase), before, RUN); };
  assert.deepEqual([await said('code'), await said('analysis', ANALYSIS)], ['missing', 'missing']);
  await project.put(DOCUMENT, '# Analysis\nmore\n');
  await project.put('src/a.txt', 'two\n');
  assert.deepEqual([await said('analysis', ANALYSIS), await said('code')], ['passed', 'missing']);
  commit('the work');
  assert.deepEqual([await said('code'), await said('analysis', ANALYSIS)], ['passed', 'passed']);
  await project.put('ignored/b.txt', 'x');
  for (const where of ['src/not-there.txt', '../orders/src/a.txt', 'ignored/b.txt', '.gitignore', path.join(project.folder, 'src', 'a.txt')]) assert.equal(await said('code', { artifacts: [{ path: 'src/a.txt' }, { path: where }] }), 'missing', where);
});

test('when a later handoff cannot be read nobody can say how it ended, and one that is only wrong changes nothing', async (t) => {
  const { results, order, hand, place } = await createProject(t);
  await hand(1, { run: EARLIER });
  const before = await results.resultsNow(order('checks'));
  await hand(2, { status: 'perfect' });
  assert.equal(await results.delivered(order('checks'), before, RUN), 'missing');
  await writeFile(path.join(place, '0003.json'), '{"schema":');
  await assert.rejects(results.delivered(order('checks'), before, RUN), /cannot be read/);
  await hand(4);
  assert.equal(await results.delivered(order('checks'), before, RUN), 'passed');
  await writeFile(path.join(place, '0005.json'), 'no');
  await assert.rejects(results.delivered(order('checks'), before, RUN), /cannot be read/);
});

test('a handoff that is reached through a link is not valid, whether the file or a folder above it is the link', withLinks, async (t) => {
  const { readerFor, folder, hand, place, home } = await createProject(t);
  await hand(1);
  const all = () => readerFor(folder)(TASK).then((list) => list.map(({ valid }) => valid));
  assert.deepEqual(await all(), [true]);
  const outside = path.join(home, 'outside');
  await mkdir(outside);
  await writeFile(path.join(outside, '0002.json'), await readFile(path.join(place, '0001.json')));
  await symlink(path.join(outside, '0002.json'), path.join(place, '0002.json'));
  assert.deepEqual(await all(), [true, false]);
  await rm(path.join(place, '0002.json'));
  await rename(place, path.join(outside, 'PRE-70'));
  await symlink(path.join(outside, 'PRE-70'), place);
  const seen = await all().catch(() => ['not read']);
  assert.equal(seen.includes(true), false);
});

test('the app itself refuses a link, also when the program says that all is well', withLinks, async (t) => {
  const { main, folder, home, hand, place, branch } = await createProject(t);
  await hand(1);
  const outside = path.join(home, 'outside');
  await rename(place, outside);
  await symlink(outside, place);
  const shown = `${STATE}/blackboard/tasks/PRE-70`;
  const answer = { format: 1, trace: { state: 'read', folder: shown, handoffs: [{ file: `${shown}/0001.json`, valid: true, readable: true, handoff: { run: RUN } }] } };
  const describe = async () => ({ env: {}, searchPath: '/bin', platform: 'linux', home, pluginsDirectory: '/p', run: async (_p, args) => ({ code: 0, reason: null, stdout: args[0] === '--version' ? '24.0.0' : JSON.stringify([{ id: `${HERE.plugin}@${HERE.marketplace}`, version: '0.3.6', scope: 'user', enabled: true, installPath: '/p/x' }]) }), files: { ...files, isFile: async () => true, resolveInside: async (_a, b) => b } });
  const read = createTrace({ describe, mainOf: branch.mainOf, run: async () => ({ code: 0, stdout: JSON.stringify(answer) }) })(folder);
  assert.deepEqual((await read(TASK)).map(({ valid, handoff }) => [valid, handoff]), [[false, null]]);
  await rm(place);
  await rename(outside, place);
  assert.deepEqual((await read(TASK)).map(({ valid }) => valid), [true]);
  assert.equal(await branch.mainOf(folder), main);
});

test('the branch is another with a commit, a file, a new file, a mode or another branch, and not with a handoff', async (t) => {
  const { results, order, commit, folder, git, ...project } = await createProject(t);
  const [checks, analysis] = [() => results.branchNow(order('checks')), () => results.branchNow(order('analysis'))];
  const first = await checks();
  const quiet = await analysis();
  for (const beside of [`${STATE}/blackboard/x.json`, `${STATE}/scratch/x.md`, 'ignored/x']) await project.put(beside, 'x');
  assert.equal(await checks(), first);
  await project.put(DOCUMENT, '# Another\n');
  assert.notEqual(await checks(), first);
  assert.equal(await analysis(), quiet);
  commit('the analysis');
  assert.equal(await analysis(), quiet);
  const committed = await checks();
  assert.notEqual(committed, first);
  // git is told that the file never changes: its own status would say nothing.
  git('update-index', '--assume-unchanged', 'src/a.txt');
  await project.put('src/a.txt', 'three\n');
  assert.notEqual(await checks(), committed);
  assert.notEqual(await analysis(), quiet);
  await project.put('src/a.txt', 'one\n');
  assert.equal(await checks(), committed);
  await project.put('new file.txt', '');
  assert.notEqual(await checks(), committed);
  await rm(path.join(folder, 'new file.txt'));
  if (process.platform !== 'win32') { await chmod(path.join(folder, 'src', 'a.txt'), 0o755); assert.notEqual(await checks(), committed); await chmod(path.join(folder, 'src', 'a.txt'), 0o644); }
  git('checkout', '-q', '-b', 'elsewhere');
  assert.notEqual(await checks(), committed);
});

test('no program that the project configured is started, and what cannot be read is an error', async (t) => {
  const { results, order, git, folder, home, ...project } = await createProject(t);
  const mark = path.join(home, 'started');
  git('config', 'filter.x.clean', `touch "${mark}"; cat`);
  git('config', 'core.fsmonitor', `touch "${mark}"`);
  await project.put('.gitattributes', '*.txt filter=x\n');
  await project.put('src/a.txt', 'two\n');
  await results.branchNow(order('checks'));
  await results.resultsNow(order('checks'));
  await assert.rejects(readFile(mark), { code: 'ENOENT' });
  await assert.rejects(results.branchNow({ ...order('checks'), folder: path.join(home) }), /git/);
  await assert.rejects(results.resultsNow({ ...order('checks'), folder: path.join(home, 'nowhere') }));
});

test('each new handoff of this run is told once, one that is not valid as such, and none of before or of another run', async (t) => {
  const project = await createProject(t);
  await project.hand(1);
  const notes = [];
  const handoffs = createHandoffs({ readerFor: project.readerFor, note: (name) => notes.push(name) });
  const writes = (id) => ({ say: { type: 'assistant', parent_tool_use_id: null, message: { content: [{ type: 'tool_use', id, name: 'mcp__plugin_emberdoor-core_emberdoor__blackboard_write', input: {} }] } } });
  const wrote = (id) => ({ say: { type: 'user', parent_tool_use_id: null, message: { content: [{ type: 'tool_result', tool_use_id: id }] } } });
  const bench = await createBench(t, { handoffs, order: { folder: project.folder }, project: async () => ({ setsOrder: [], files: [] }), work: [writes('c1'), { wait: 400 }, wrote('c1'), { wait: 1_500 }, result(), { leave: true }] });
  assert.deepEqual(await bench.start(), { state: 'started' });
  await project.hand(2, { run: bench.runId });
  await project.hand(3, { run: EARLIER });
  await project.hand(4, { status: 'perfect' });
  const told = () => bench.said.filter(({ news }) => news?.kind === 'handoff').map(({ news }) => [path.basename(news.handoff.file), news.handoff.valid]);
  await until(() => told().length === 2);
  await project.hand(5, { run: bench.runId });
  await bench.over();
  assert.deepEqual([told(), notes, bench.kinds().at(-1)], [[['0002.json', true], ['0004.json', false], ['0005.json', true]], [], 'run-ended']);
});
