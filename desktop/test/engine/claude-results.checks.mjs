/** What a phase delivered, against a real repository with a worktree and the real program of the plugin that reads the handoffs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmod, mkdir, readFile, rename, rm, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as files from '../../src/computer/files.mjs';
import { createHandoffs } from '../../src/computer/engine/claude/handoffs.mjs';
import { inOrder } from '../../src/computer/engine/claude/in-order.mjs';
import { ORDER_VARIABLE, orderText } from '../../src/computer/engine/claude/options.mjs';
import { createHandoffFiles } from '../../src/computer/engine/handoff-files.mjs';
import { pageOf } from '../../src/core/engine/handoffs.mjs';
import { createTrace } from '../../src/computer/engine/claude/trace.mjs';
import { createWorkers } from '../../src/computer/engine/claude/workers.mjs';
import { skeletonOf } from '../../src/core/tasks/analysis.mjs';
import { HERE, inKernel } from '../repository.mjs';
import { createBench, later, result, until } from './claude-bench.mjs';
import { createProject, DOCUMENT, EARLIER, RUN, STATE, TASK, WHOLE } from './claude-project.mjs';

const withLinks = { skip: process.platform === 'win32' && 'a link needs a right that the test does not have' };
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
  await project.put(DOCUMENT, WHOLE);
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
  await project.put(DOCUMENT, WHOLE);
  await project.put('src/a.txt', 'two\n');
  assert.deepEqual([await said('analysis', ANALYSIS), await said('code')], ['passed', 'missing']);
  commit('the work');
  assert.deepEqual([await said('code'), await said('analysis', ANALYSIS)], ['passed', 'passed']);
  await project.put('ignored/b.txt', 'x');
  for (const where of ['src/not-there.txt', '../orders/src/a.txt', 'ignored/b.txt', '.gitignore', path.join(project.folder, 'src', 'a.txt')]) assert.equal(await said('code', { artifacts: [{ path: 'src/a.txt' }, { path: where }] }), 'missing', where);
});

test('an analysis that lacks a part is invalid, and one that the handoff does not name is missing', async (t) => {
  const { results, order, hand, ...project } = await createProject(t);
  const before = await results.resultsNow(order('analysis'));
  const said = async (more) => { await hand(1, more); return results.delivered(order('analysis'), before, RUN); };
  await project.put(DOCUMENT, skeletonOf({ language: 'en', title: 'Move a booking' }));
  assert.equal(await said(ANALYSIS), 'invalid');
  await project.put(DOCUMENT, WHOLE);
  assert.equal(await said(ANALYSIS), 'passed');
  await project.put('docs/tasks/PRE-70/notes.md', 'x');
  assert.equal(await said({ artifacts: [{ path: 'docs/tasks/PRE-70/notes.md' }] }), 'missing');
  await rm(path.join(project.folder, 'docs'), { recursive: true });
  await project.put('elsewhere.md', 'x');
  assert.equal(await said({ artifacts: [{ path: 'elsewhere.md' }] }), 'missing', 'there is no folder of the task');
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
  const bench = await createBench(t, { handoffs, order: { folder: project.folder }, work: [writes('c1'), { wait: 400 }, wrote('c1'), { wait: 1_500 }, result(), { leave: true }] });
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

test('the end of the phase is told after the handoffs that were there by then, and all that follows stays behind it', async () => {
  const [told, looks] = [[], []];
  const { say, over } = inOrder({ say: (...news) => told.push(...news), look: () => new Promise((resolve) => { looks.push(resolve); }) });
  const names = () => told.map((news) => (news === null ? null : news.kind)).join();
  say({ kind: 'ready' });
  say({ kind: 'phase-ended', status: 'completed' });
  say({ kind: 'worker-busy' });
  say({ kind: 'phase-ended', status: 'failed' });
  say(null);
  await later(0);
  assert.equal(names(), 'ready');
  told.push({ kind: 'handoff' });
  looks[0]();
  await later(0);
  assert.equal(names(), 'ready,handoff,phase-ended,worker-busy');
  const rest = over(false);
  looks[1]();
  await rest;
  assert.equal(names(), 'ready,handoff,phase-ended,worker-busy,phase-ended,');
  told.length = 0;
  say({ kind: 'phase-ended', status: 'completed' });
  say({ kind: 'worker-ended' });
  await over(true);
  assert.equal(names(), 'phase-ended,worker-ended', 'a person waits: nothing is looked for, and nothing is lost');
  looks[2]();
  await later(0);
  say({ kind: 'phase-ended', status: 'stopped' });
  assert.equal(names(), 'phase-ended,worker-ended,phase-ended');
});

test('a stop that comes when the process is gone and the handoffs are being read waits for nobody', async (t) => {
  let isLast = false;
  const slow = { watch: () => ({ ready: Promise.resolve(), hear() {}, look: async () => {}, close: (isCut) => { isLast = true; return isCut ? Promise.resolve() : new Promise(() => {}); }, isUnread: () => false }) };
  const bench = await createBench(t, { handoffs: slow });
  await bench.start();
  await until(() => isLast);
  const from = Date.now();
  await bench.program.stop(bench.runId, 'now');
  assert.ok(Date.now() - from < 2_000);
  assert.deepEqual(bench.ended(), ['stopped']);
});

/** What the documentation says of a variable in `.mcp.json`: `${NAME:-other}` is the value, or `other` when it is not set. */
const filled = (text, env) => text.replace(/\$\{(\w+)(?::-([^}]*))?\}/g, (all, name, other) => env[name] ?? other ?? all);

/** Starts the server of the plugin as its `.mcp.json` says, with the environment that the run was started with, and calls one tool. */
async function callServer(env, folder, name, args) {
  const root = path.resolve(fileURLToPath(inKernel('')));
  const { emberdoor: server } = JSON.parse(await readFile(inKernel('.mcp.json'), 'utf8')).mcpServers;
  const known = { ...env, CLAUDE_PLUGIN_ROOT: root, CLAUDE_PROJECT_DIR: folder };
  const own = Object.fromEntries(Object.entries(server.env).map(([key, value]) => [key, filled(value, known)]));
  // Only what the file names, and what a program needs to run: so the order can come from nowhere else.
  const child = spawn(process.execPath, server.args.map((one) => filled(one, known)), { cwd: folder, env: { PATH: process.env.PATH, HOME: env.HOME, SYSTEMROOT: process.env.SYSTEMROOT ?? '', ...own }, stdio: ['pipe', 'pipe', 'ignore'] });
  const lines = [{ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } } }, { jsonrpc: '2.0', method: 'notifications/initialized' }, { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: args } }];
  child.stdin.end(lines.map((line) => `${JSON.stringify(line)}\n`).join(''));
  const said = (await Array.fromAsync(child.stdout.setEncoding('utf8'))).join('').split('\n').filter(Boolean).map((line) => JSON.parse(line));
  return said.find(({ id }) => id === 2).result;
}

test('the order of the app reaches the server of the plugin as its file hands it on, and the handoff has one name for the event and for the trace', async (t) => {
  const project = await createProject(t);
  const seen = [];
  const workers = createWorkers({ say: () => {} });
  const hear = (message) => { workers.hear(message); watching.hear(message); };
  const watching = createHandoffs({ readerFor: project.readerFor, note: () => {} }).watch({ runId: RUN, order: project.order('code'), say: (news) => seen.push(news), workerOf: workers.ofCall });
  await watching.ready;
  const env = { HOME: project.home, [ORDER_VARIABLE]: orderText({ runId: RUN, order: project.order('code') }) };
  const handoff = { schema: 'handoff.v3', producedBy: 'emberdoor-dev:spring-engineer', to: ['next'], wave: 'one', status: 'complete', artifacts: [{ path: 'src/a.txt' }], summary: 'Done.', task: 'PRE-1', run: 'made-up' };
  const call = ['blackboard_write', { wave: 'one', agent: 'emberdoor-dev:spring-engineer', schema: 'handoff.v3', data: handoff }];
  hear({ type: 'system', subtype: 'task_started', task_id: 'a1', task_type: 'local_agent', subagent_type: 'emberdoor-dev:spring-engineer' });
  hear({ type: 'assistant', agent_id: 'a1', message: { content: [{ type: 'tool_use', id: 'c1', name: 'mcp__plugin_emberdoor-core_emberdoor__blackboard_write', input: {} }] } });
  const answer = await callServer(env, project.folder, ...call);
  assert.notEqual(answer.isError, true, JSON.stringify(answer));
  hear({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'c1', content: answer.content }] } });
  await watching.close(false);
  // The reader of the engine and the one of the page "Passages" (C10) are two: both ask the real program of the plugin.
  const page = await createHandoffFiles({ workbench: { describe: project.describe } }).read(project.folder, 'PRE-70');
  assert.equal(page.state, 'read', page.reason);
  const [{ file, handoff: kept }] = page.handoffs;
  assert.deepEqual([kept.task, kept.run], ['PRE-70', RUN], 'what the agent typed is replaced by the order');
  const worker = { id: 'a1', run: 1, agent: 'emberdoor-dev:spring-engineer', parent: null };
  assert.deepEqual(seen, [{ kind: 'handoff', worker, handoff: { file, valid: true } }], 'the real answer of the server says which file is of which call');
  assert.equal(file, `${STATE}/blackboard/tasks/PRE-70/0001.json`);
  assert.equal(pageOf(page, { file: seen[0].handoff.file }).paper.state, 'read', 'the document that a figure carries opens');
  // Without the variable nothing is kept with the task: this is how it would look if it did not arrive.
  await callServer({ HOME: project.home }, project.folder, ...call);
  assert.equal((await project.readerFor(project.folder)(TASK)).length, 1);
});
