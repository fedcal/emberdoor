/**
 * What agents handed over in a task (src/core/engine/handoffs.mjs), read by the program of the plugin itself in real folders
 * (src/computer/engine/handoff-files.mjs). No Claude Code is started: its answers are written here.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, renameSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeHandoff } from '../../../plugins/emberdoor-core/lib/task-trace.mjs';
import { placeIn, project, put, tempDir, WORK } from '../../../plugins/emberdoor-core/test/task-trace-fixtures.mjs';
import * as realFiles from '../../src/computer/files.mjs';
import { createHandoffFiles } from '../../src/computer/engine/handoff-files.mjs';
import { doingOf, keyOf, pageOf, readTrace } from '../../src/core/engine/handoffs.mjs';
import { FORMER, PRODUCT } from '../../src/core/identity.mjs';

const KEY = 'PRE-70';
const PLUGINS = fileURLToPath(new URL('../../../plugins', import.meta.url));
const BIN = path.dirname(process.execPath);
const ended = (stdout, more = {}) => ({ code: 0, stdout, stderr: '', reason: null, ...more });

/** A computer with the plugin of this repository. `more` changes what Claude Code says of it. */
function computer({ install = {}, node = 'v24.0.0', plugins = PLUGINS, claude = true, startProgram } = {}) {
  const isClaude = (file) => /^claude(?:\.exe)?$/.test(path.basename(file));
  const files = { ...realFiles, isFile: async (file) => (isClaude(file) ? claude : realFiles.isFile(file)) };
  const list = [{ id: `${PRODUCT.plugin}@${PRODUCT.marketplace}`, version: '99.0.0', enabled: true, installPath: path.join(plugins, PRODUCT.plugin), ...install }];
  const run = async (file, args) => ended(args[0] === 'plugin' ? JSON.stringify(list) : isClaude(file) ? '2.1.358' : node);
  const machine = { env: { PATH: process.env.PATH, ...(process.env.SystemRoot && { SystemRoot: process.env.SystemRoot }) }, searchPath: BIN, platform: process.platform, home: tempDir('person'), files, run, pluginsDirectory: plugins };
  return createHandoffFiles({ workbench: { describe: async () => machine } }, startProgram);
}

const fileOf = (root, number) => path.join(placeIn(root, KEY), `${String(number).padStart(4, '0')}.json`);
const nameOf = (number) => `.emberdoor/blackboard/tasks/${KEY}/${String(number).padStart(4, '0')}.json`;
const write = (root, more = {}, given = {}) => writeHandoff(root, { ...WORK, ...more }, { ordered: KEY, run: 'r-1', ...given });
const pageIn = async (root, file = null) => pageOf(await computer().read(root, KEY), { file });

/** An answer of the program with these files, for what no real folder can hold. */
const HANDOFF = { schema: 'handoff.v3', producedBy: 'solution-architect', to: ['requirements-analyst'], wave: 'analysis', status: 'complete', artifacts: [{ path: 'docs/a.md' }], summary: 'Two ways.', task: KEY, run: 'r-1', round: 1 };
const entry = (number, more = {}, about = {}) => ({ file: nameOf(number), valid: true, readable: true, why: [], handoff: { ...HANDOFF, ...more }, ...about });
const trace = (more = {}) => ({ state: 'read', folder: `.emberdoor/blackboard/tasks/${KEY}`, handoffs: [], stops: [], counts: [], unreadLines: 0, ...more });
const answered = (given, more) => readTrace(ended(JSON.stringify({ format: 1, trace: given }), more), KEY);
const stop = (more = {}) => ({ at: '2026-12-25T10:00:00Z', gate: 'handoff-contract', what: 'handoff', by: 'spring-engineer', wave: 'development', why: ['#: missing required property "summary"'], ...more });

test('the key of a task is what stands after its last #', () => {
  assert.deepEqual(['github:example/orders#70', 'jira:example.atlassian.net/PRE#PRE-70', 'local:#LOCAL-1'].map(keyOf), ['70', 'PRE-70', 'LOCAL-1']);
});

test('a real folder is read by the program of the plugin: the newest first, and it is the one that is open', async () => {
  const root = project();
  assert.deepEqual([(await pageIn(root)).state, (await pageIn(root)).passages, (await pageIn(root)).paper], ['read', [], null], 'nothing is kept yet');
  write(root, { producedBy: 'requirements-analyst', to: ['spring-engineer'], artifacts: [{ path: 'docs/tasks/PRE-70/analysis.md' }, { path: 'b.md' }], assumptions: ['The calendar is one.'], requestedAction: 'Write the code.', expectedOutput: 'A branch.', inReplyTo: 'a.json' });
  write(root, { producedBy: 'spring-engineer', to: ['appsec-reviewer'], run: undefined }, { run: null });
  const page = await pageIn(root);
  assert.deepEqual(page.passages.map(({ number, from, to, title, more }) => [number, from, to, title, more]), [[2, 'spring-engineer', ['appsec-reviewer'], 'analysis.md', 0], [1, 'requirements-analyst', ['spring-engineer'], 'analysis.md', 1]]);
  assert.deepEqual([page.paper.state, page.paper.number, page.paper.run, page.paper.round], ['read', 2, null, 1], 'without a run it is of no run');
  const first = (await pageIn(root, nameOf(1))).paper;
  assert.deepEqual([first.gives, first.asks, first.wants, first.assumed, first.artifacts, first.answers, first.run], [WORK.summary, 'Write the code.', 'A branch.', ['The calendar is one.'], ['docs/tasks/PRE-70/analysis.md', 'b.md'], 'a.json', 'r-1']);
});

test('it is looked at again when it is opened: a link that by then leads out opens nothing and says so', async (t) => {
  const root = project();
  write(root);
  write(root, { summary: 'A second one.' });
  const before = await pageIn(root);
  assert.equal(before.paper.file, nameOf(2));
  const outside = path.join(tempDir('outside'), 'other.json');
  renameSync(fileOf(root, 1), outside);
  try { symlinkSync(outside, fileOf(root, 1)); } catch { t.skip('no links on this disk'); return; }
  const after = await pageIn(root, before.passages[1].file);
  assert.deepEqual([after.paper.state, after.paper.reason], ['refused', 'link']);
  assert.doesNotMatch(JSON.stringify(after), new RegExp(WORK.summary), 'nothing of what the link leads to is given');
  assert.deepEqual([after.passages.length, after.unverified.map(({ number, reason }) => [number, reason])], [1, [[1, 'link']]]);
  unlinkSync(fileOf(root, 1));
  assert.deepEqual((await pageIn(root, nameOf(1))).paper, { state: 'refused', file: nameOf(1), reason: 'gone', why: [] });
});

test('the folder itself turned into a link gives no list, and says that it is a link', async (t) => {
  const root = project();
  write(root);
  const outside = path.join(tempDir('outside'), 'tasks');
  renameSync(placeIn(root, KEY), outside);
  try { symlinkSync(outside, placeIn(root, KEY), 'junction'); } catch { t.skip('no links on this disk'); return; }
  assert.deepEqual(await pageIn(root), { state: 'not-read', reason: 'link' });
});

test('a document that cannot be verified is listed with why, and is never one that was passed', async () => {
  const root = project();
  write(root);
  put(fileOf(root, 2), '{ half');
  put(fileOf(root, 3), JSON.stringify({ ...HANDOFF, summary: undefined }));
  put(fileOf(root, 4), JSON.stringify({ ...HANDOFF, task: 'PRE-71' }));
  const page = await pageIn(root, nameOf(3));
  assert.deepEqual([page.passages.length, page.unverified.map(({ number }) => number)], [1, [4, 3, 2]]);
  assert.deepEqual([page.paper.state, page.paper.reason, page.paper.why], ['refused', 'changed', ['#: missing required property "summary"']]);
});

test('one that was rejected says why and what is next: once more, and then a person', async () => {
  const root = project();
  const developer = { producedBy: 'spring-engineer', wave: 'development' };
  write(root, { ...developer, summary: undefined, artifacts: [] });
  const [once] = (await pageIn(root)).returned;
  assert.deepEqual([once.by, once.wave, once.times, once.kind, once.parts.toSorted(), once.next, once.moments.length], ['spring-engineer', 'development', 1, 'form', ['artifacts', 'summary'], 'again', 1]);
  write(root, { ...developer, summary: 7 });
  const [twice] = (await pageIn(root)).returned;
  assert.deepEqual([twice.times, twice.parts, twice.next, twice.why], [2, ['summary'], 'person', ['#/summary: expected string, got integer']]);
  write(root, developer);
  assert.equal((await pageIn(root)).returned[0].next, 'both', 'a valid one is there too, and nothing says which came first');
});

test('who is not named, a credential, a link and an unknown gate have their own next step', () => {
  const next = (more) => { const { kind, next: then, by } = pageOf(answered(trace({ stops: [stop(more)] })), {}).returned[0]; return [kind, then, by]; };
  assert.deepEqual(next({ gate: 'secret:aws-access-key', why: ['x'] }), ['credential', 'again', 'spring-engineer']);
  assert.deepEqual(next({ gate: 'handoff-link' }), ['link', 'person', 'spring-engineer']);
  assert.deepEqual(next({ gate: 'other' }), ['other', 'person', 'spring-engineer']);
  assert.deepEqual(next({ by: 'none' }), ['form', 'again', null]);
  assert.deepEqual(next({ by: 'other', wave: 'none' }), ['form', 'again', null]);
  const page = pageOf(answered(trace({ stops: [stop(), stop({ gate: 'secret:x', what: 'Write', by: undefined, wave: undefined, why: undefined })], unreadLines: 3 })), {});
  assert.deepEqual([page.returned.length, page.unread], [1, 3], 'what a gate stopped elsewhere is not a handoff');
});

test('a stop with a time that is none is still counted, and its time is not known', () => {
  const [{ times, moments }] = pageOf(answered(trace({ stops: [stop(), stop({ at: 'yesterday' })] })), {}).returned;
  assert.deepEqual([times, moments.length, moments[0].at !== null, moments[1].at], [2, 2, true, null]);
});

test('the earlier and the later time of the same work are found, and a round that is not known stays so', () => {
  const page = (file) => pageOf(answered(trace({ handoffs: [entry(1), entry(2, { to: ['ux-architect'] }), entry(3, { round: 2 }), entry(4, { round: undefined, wave: 'code' })] })), { file });
  assert.deepEqual([page(nameOf(1)).paper.newer, page(nameOf(1)).paper.older], [{ file: nameOf(3), round: 2 }, null]);
  assert.deepEqual([page(nameOf(3)).paper.newer, page(nameOf(3)).paper.older], [null, { file: nameOf(1), round: 1 }]);
  assert.deepEqual([page(nameOf(4)).paper.round, page(nameOf(4)).paper.newer, page(nameOf(4)).paper.older], [null, null, null]);
});

test('a document from before the tasks names no run and no receiver that it does not have', () => {
  const old = { schema: 'handoff.v1', producedBy: 'a', wave: 'b', status: 'complete', artifacts: [{ path: 'x/', schema: 'plan.v1' }], summary: 's' };
  const { paper } = pageOf(answered(trace({ handoffs: [entry(1, {}, { handoff: old })] })), {});
  assert.deepEqual([paper.before, paper.to, paper.run, paper.round, paper.asks, paper.assumed, paper.title], [true, [], null, null, null, null, 'x']);
});

test('hidden characters are shown as a mark, and the lines of a text stay lines', () => {
  const { paper } = pageOf(answered(trace({ handoffs: [entry(1, { summary: 'one\ntwo\u202Ethree', producedBy: 'a\u200Bb' })] })), {});
  assert.deepEqual([paper.gives, paper.from], ['one\ntwo\uFFFDthree', 'a\uFFFDb']);
});

test('what the program says is not believed beyond its form', () => {
  const lies = [entry(1, { task: 'PRE-71' }), entry(2, { schema: 'note.v1' }), entry(3, { producedBy: 7 }), entry(4, { to: 'x' }), entry(5, { artifacts: [{}] }), entry(6, {}, { valid: false, why: ['no'] })];
  const page = pageOf(answered(trace({ handoffs: lies })), {});
  assert.deepEqual([page.passages, page.unverified.length, page.paper], [[], 6, null]);
  assert.doesNotMatch(JSON.stringify(page), /Two ways/);
  const odd = { state: 'not-read', reason: 'answer' };
  for (const wrong of [trace({ handoffs: null }), trace({ stops: [7] }), trace({ handoffs: [entry(1, {}, { file: '../../etc/0001.json' })] }), trace({ handoffs: [entry(1, {}, { file: `/x/blackboard/tasks/${KEY}/0001.json` })] }), trace({ handoffs: [entry(1, {}, { file: '.emberdoor/blackboard/tasks/PRE-71/0001.json' })] }), trace({ handoffs: [entry(1, {}, { why: 'x' })] }), trace({ unreadLines: -1 }), { state: 'else' }, null]) assert.deepEqual(answered(wrong), odd, JSON.stringify(wrong));
  for (const wrong of [ended('no'), ended('{"format":2}'), ended('{"format":1,"problem":"x"}'), ended(JSON.stringify({ format: 1, trace: trace() }), { code: 2 }), ended('', { code: 1 })]) assert.deepEqual(readTrace(wrong, KEY), odd);
  assert.deepEqual(answered(trace({ handoffs: [entry(1, {}, { file: `${FORMER.folder}/blackboard/tasks/${KEY}/0001.json` })] })).state, 'read', 'a second state folder is a folder of the project too');
});

test('when nobody could look the reason is said, and never that nothing happened', async () => {
  const reasons = { 'not-a-key': 'key', 'other-spelling': 'key', 'no-repository': 'repository', 'checkout-not-known': 'repository', 'not-initialised': 'no-state', 'place-not-read': 'folder', 'something-new': 'answer' };
  for (const [reason, group] of Object.entries(reasons)) assert.deepEqual(answered({ state: 'not-read', reason, say: 'x' }, { code: 2 }), { state: 'not-read', reason: group }, reason);
  for (const [reason, group] of Object.entries({ timeout: 'late', 'too-much': 'answer', ENOENT: 'answer', stopped: 'answer' })) assert.deepEqual(readTrace(ended('', { code: null, reason }), KEY), { state: 'not-read', reason: group });
  assert.deepEqual(pageOf({ state: 'not-read', reason: 'late' }, {}), { state: 'not-read', reason: 'late' });
  assert.equal((await computer().read(tempDir('bare'), KEY)).reason, 'repository');
  assert.equal((await computer().read(project({ state: null }), KEY)).reason, 'no-state');
  assert.equal((await computer().read(path.join(tempDir('gone'), 'x'), KEY)).reason, 'answer');
});

test('only the installed plugin is asked, with the task on its standard input, and one that is off or old is not', async () => {
  const root = project();
  const asked = [];
  const startProgram = async (file, args, given) => { asked.push([file, args, given]); return ended(JSON.stringify({ format: 1, trace: trace() })); };
  await computer({ startProgram }).read(root, KEY);
  const [[file, args, given]] = asked;
  assert.deepEqual([path.dirname(file), args.length, path.basename(args[0]), JSON.parse(given.input)], [BIN, 1, 'task-trace.mjs', { ask: 'trace', folder: root, task: KEY }]);
  assert.notEqual(given.cwd, root, 'it is not started in the project');
  const refused = async (more) => (await computer({ startProgram, ...more }).read(root, KEY)).reason;
  assert.equal(await refused({ claude: false }), 'plugin');
  assert.equal(await refused({ install: { enabled: false } }), 'plugin');
  assert.equal(await refused({ install: { version: '0.1.0' } }), 'plugin');
  assert.equal(await refused({ install: { id: `${PRODUCT.plugin}@elsewhere` } }), 'plugin');
  assert.equal(await refused({ node: 'v18.0.0' }), 'node');
  const older = tempDir('plugins');
  mkdirSync(path.join(older, PRODUCT.plugin, 'bin'), { recursive: true });
  writeFileSync(path.join(older, PRODUCT.plugin, 'bin', `${PRODUCT.command}.mjs`), '');
  assert.equal(await refused({ plugins: older }), 'plugin', 'a version without that program');
  assert.equal(asked.length, 1);
});

test('what a tool does is said in a word, and one that is not known by its name', () => {
  assert.deepEqual([null, 'Edit', 'Write', 'Read', 'Grep', 'Bash', 'WebFetch', 'Agent', 'mcp__x'].map(doingOf), [null, 'writes', 'writes', 'reads', 'reads', 'commands', 'web', 'calls', 'uses']);
});
