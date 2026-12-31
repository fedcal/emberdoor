/**
 * What is kept of a task is really kept, for a run that the app ordered and for no other (slice K5 of
 * docs/requirements/app-tasks-plan.md; interface 3.12). The server, the gates and the reader run as processes, in real
 * git worktrees. No model and no Claude Code is started: whether Claude Code hands the variable to the server of a plugin
 * is NOT tested here.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { startBudget, stopBudget } from '../lib/judge-budget.mjs';
import { PRODUCT_NAMES, STATE_DIRS } from '../lib/names.mjs';
import { readTrace } from '../lib/task-trace.mjs';
import { CLAIM, CLAIMS_LEVEL, edit, user, writeTranscript } from './gate-harness.mjs';
import { HANDOFF } from './task-contract-fixtures.mjs';
import { WORK, placeIn, project, put, read, tempDir, without, worktree } from './task-trace-fixtures.mjs';
import { AS_IT_STANDS, ORDER, TOKEN, eventsOf, filesIn, hook, orderFor, readerProgram, session, stopsOf, tools } from './task-wiring-fixtures.mjs';

const CORE = fileURLToPath(new URL('..', import.meta.url));
const textOf = (...parts) => fs.readFileSync(path.join(CORE, ...parts), 'utf8');
const EARLIER = STATE_DIRS[0];
const UNREADABLE = 'Not kept with a task: the order cannot be read.';
const V2 = { ...without(HANDOFF, 'task', 'round'), schema: 'handoff.v2' };
const FACT = { title: 'The export keeps its header', body: 'Why: the office reads it. How to apply: keep line one.', type: 'convention' };

const write = (schema, data, agent = 'test-agent') => ['blackboard_write', { wave: 'development', agent, schema, data }];
const copyIn = (tree, agent = 'test-agent') => path.join(tree, '.emberdoor', 'blackboard', 'development', `${agent}.json`);
/** A project and the worktree of its task PRE-70. */
function started(options) {
  const root = project(options);
  return { root, tree: worktree(root, 'PRE-70') };
}
const without70 = (root) => assert.equal(fs.existsSync(path.join(root, '.emberdoor', 'blackboard', 'tasks')), false, 'no folder for tasks');

/* ---------------------------------------------------------------- the calls of the gates */

const push = { tool_name: 'Bash', tool_input: { command: 'git push --force origin main' } };
const DENIED = {
  'guard-bash: a rule': ['guard-bash', () => push, 'git-push-force Bash'],
  'guard-bash: PowerShell': ['guard-bash', () => ({ ...push, tool_name: 'PowerShell' }), 'git-push-force PowerShell'],
  'guard-bash: a command of a skill': ['guard-bash', () => ({ ...push, hook_event_name: 'PreSkillShellCommand', command_name: 'a-skill' }), 'git-push-force Bash'],
  'guard-bash: a question that a skill cannot ask': ['guard-bash', () => ({ tool_name: 'Bash', hook_event_name: 'PreSkillShellCommand', command_name: 'a-skill', tool_input: { command: 'echo x > .github/workflows/ci.yml' } }), 'protected-path Bash'],
  'guard-bash: a credential': ['guard-bash', () => ({ tool_name: 'Bash', tool_input: { command: `echo ${TOKEN} > a.txt` } }), 'secret:github-token Bash'],
  'guard-bash: too long': ['guard-bash', () => ({ tool_name: 'Bash', tool_input: { command: `echo ${'x'.repeat(100_001)}` } }), 'command-too-long Bash'],
  'guard-bash: a second state folder': ['guard-bash', () => ({ tool_name: 'Bash', tool_input: { command: `mkdir -p ${EARLIER} && echo x > ${EARLIER}/a.txt` } }), 'second-state-folder Bash'],
  'guard-bash: a call without its command': ['guard-bash', () => ({ tool_name: 'Bash', tool_input: {} }), 'unreadable-input Bash'],
  'guard-write: a credential': ['guard-write', (cwd) => ({ tool_name: 'Write', tool_input: { file_path: path.join(cwd, 'a.txt'), content: TOKEN } }), 'secret:github-token Write'],
  'guard-write: a second state folder': ['guard-write', (cwd) => ({ tool_name: 'Write', tool_input: { file_path: path.join(cwd, EARLIER, 'a.txt'), content: 'x' } }), 'second-state-folder Write'],
  'guard-write: a call without its text': ['guard-write', (cwd) => ({ tool_name: 'Edit', tool_input: { file_path: path.join(cwd, 'a.txt') } }), 'unreadable-input Edit'],
  'connector-gate: no approver': ['connector-gate', () => ({ tool_name: 'mcp__acme__send_invoice', tool_input: {} }), 'connector-approver mcp__acme__send_invoice', { scale: 'enterprise' }],
  'stop-verify: the end of a turn': ['stop-verify', (cwd) => ({ hook_event_name: 'Stop', last_assistant_message: 'All tests pass.', transcript_path: transcript() }), 'verify-before-claiming Stop'],
  'stop-verify: the end of a subagent': ['stop-verify', (cwd) => ({ hook_event_name: 'SubagentStop', agent_id: 'a1', agent_type: 'x', last_assistant_message: CLAIM, agent_transcript_path: transcript(edit(path.join(cwd, 'src', 'a.js'))) }), 'verify-before-claiming SubagentStop', CLAIMS_LEVEL],
};
const transcript = (...entries) => writeTranscript(tempDir('transcript'), [user('do it'), ...entries]);
const LET_THROUGH = {
  'guard-bash: allowed': ['guard-bash', () => ({ tool_name: 'Bash', tool_input: { command: 'git status' } })],
  'guard-bash: a question': ['guard-bash', () => ({ tool_name: 'Bash', tool_input: { command: 'echo x > .github/workflows/ci.yml' } })],
  'guard-bash: a rule softened to a question': ['guard-bash', () => push, { enforcement: 'warn' }],
  'guard-bash: switched off': ['guard-bash', () => push, { enforcement: 'off' }],
  'guard-write: allowed': ['guard-write', (cwd) => ({ tool_name: 'Write', tool_input: { file_path: path.join(cwd, 'a.txt'), content: 'x' } })],
  'guard-write: a question': ['guard-write', (cwd) => ({ tool_name: 'Write', tool_input: { file_path: path.join(cwd, '.github', 'workflows', 'ci.yml'), content: 'x' } })],
  'connector-gate: a question': ['connector-gate', () => ({ tool_name: 'mcp__acme__send_invoice', tool_input: {} })],
  'stop-verify: allowed': ['stop-verify', (cwd) => ({ hook_event_name: 'Stop', last_assistant_message: 'I read the file.', transcript_path: transcript() })],
};
/** `tree` with `cfg` as its settings. */
function withSettings(tree, cfg = {}) {
  fs.writeFileSync(path.join(tree, '.emberdoor', 'config.json'), JSON.stringify(cfg));
  return tree;
}
/** Without the names of the folders of this run, which are made up. */
const shown = (answer) => JSON.parse(JSON.stringify(answer).replace(/(emberdoor-trace-[a-z]+-)\w{6}/g, '$1'));

/* ------------------------------------------------------------------------------ the order */

describe('the order', () => {
  /** The module as a process with this variable would load it. */
  const load = async (order) => {
    const before = process.env[ORDER];
    if (order === undefined) delete process.env[ORDER]; else process.env[ORDER] = order;
    try { return await import(`../lib/task-order.mjs?${Math.random()}`); } finally { if (before === undefined) delete process.env[ORDER]; else process.env[ORDER] = before; }
  };

  test('absent, empty, or the text of .mcp.json as it stands: no order', async () => {
    const { readOrder } = await load();
    for (const value of [undefined, '', AS_IT_STANDS]) assert.deepEqual(readOrder(value), { state: 'none' });
    assert.equal(JSON.parse(textOf('.mcp.json')).mcpServers.emberdoor.env[ORDER], AS_IT_STANDS);
  });

  test('all of it or nothing: a part that is missing or wrong makes the whole unreadable, and its text is not given', async () => {
    const { readOrder } = await load();
    const folder = tempDir('order');
    const file = path.join(folder, 'a.txt');
    put(file, 'x');
    assert.deepEqual(readOrder(orderFor(folder)), { state: 'read', task: 'PRE-70', run: 'run-1', folder });
    const wrong = [{ v: 2 }, { v: '1' }, { v: undefined }, { task: undefined }, { task: '../x' }, { task: 70 }, { run: undefined }, { run: '' }, { run: 7 },
      { folder: undefined }, { folder: 'a/b' }, { folder: '' }, { folder: path.join(folder, 'gone') }, { folder: file }];
    for (const over of wrong) assert.deepEqual(readOrder(orderFor(folder, over)), { state: 'unreadable' }, JSON.stringify(over));
    for (const text of ['{', 'null', '[]', '"x"', ' ', AS_IT_STANDS.slice(1), `${orderFor(folder)}${orderFor(folder)}`]) assert.deepEqual(readOrder(text), { state: 'unreadable' }, text);
  });

  test('a record never ends a hook: not when it fails, not when the work of the gate is used up', async (t) => {
    const { root, tree } = started();
    const { noteDeny } = await load(orderFor(tree));
    startBudget(() => assert.fail('the record gave an answer of its own'), { maxSteps: 1 });
    t.after(stopBudget);
    noteDeny('git-push-force', 'Bash');
    assert.deepEqual(stopsOf(root), ['git-push-force Bash']);
    t.mock.method(performance, 'now', () => { throw new Error('no clock'); });
    noteDeny('git-push-force', 'Bash');
    assert.equal(stopsOf(root).length, 1);
  });

  test('a gate that is already late gives its answer and keeps no record', async (t) => {
    const { root, tree } = started();
    const { NOTE_UNTIL_MS, noteDeny } = await load(orderFor(tree));
    const shortest = Math.min(...['PreToolUse', 'Stop'].flatMap((e) => JSON.parse(textOf('hooks', 'hooks.json')).hooks[e]).flatMap((e) => e.hooks).map((h) => h.timeout * 1000));
    assert.ok(NOTE_UNTIL_MS <= (shortest * 2) / 3, 'a third of the limit is left for the disk');
    t.mock.method(performance, 'now', () => NOTE_UNTIL_MS + 1);
    noteDeny('git-push-force', 'Bash');
    assert.deepEqual(stopsOf(root), []);
  });
});

/* ------------------------------------------------------------------------- without an order */

describe('without an order nothing is different', () => {
  const calls = [write('handoff.v3', WORK), write('handoff.v3', [WORK, HANDOFF], 'two'), write('handoff.v2', V2, 'old'), write('handoff.v3', { ...WORK, status: 'x' }, 'bad'),
    write('handoff.v3', { ...WORK, summary: TOKEN }, 'secret'), ['memory_write', FACT], ['memory_write', { ...FACT, body: TOKEN }], ['blackboard_read', { wave: 'development' }]];

  test('the server: absent, empty and as it stands give the same answers, files and events, on the branch of a task too', async () => {
    const seen = [];
    for (const order of [undefined, '', AS_IT_STANDS]) {
      const { root, tree } = started();
      seen.push({ answers: shown(await tools(tree, calls, order)), files: shown(filesIn(tree)), events: eventsOf(tree) });
      without70(root);
      without70(tree);
    }
    assert.deepEqual(seen[1], seen[0]);
    assert.deepEqual(seen[2], seen[0]);
    assert.doesNotMatch(JSON.stringify(seen[0].answers), /[Kk]ept with|the order/);
  });

  test('an order that cannot be read: the same, and blackboard_write adds its one line', async () => {
    const [plain, other] = [started(), started()];
    const before = shown(await tools(plain.tree, calls));
    const after = shown(await tools(other.tree, calls, '{'));
    const written = ([name], { failed }) => name === 'blackboard_write' && !failed;
    assert.deepEqual(after, before.map((a, i) => (written(calls[i], a) ? { ...a, text: `${a.text}\n${UNREADABLE}` } : a)));
    assert.deepEqual(shown([filesIn(other.tree), eventsOf(other.tree)]), shown([filesIn(plain.tree), eventsOf(plain.tree)]));
    without70(other.root);
  });

  test('the gates answer the same without an order, with one, and with one that cannot be read', () => {
    const [plain, unread, ordered] = [started(), started(), started()];
    const runs = [[plain.tree, undefined], [unread.tree, '{'], [ordered.tree, orderFor(ordered.tree)]];
    for (const [name, [gate, input, ...rest]] of Object.entries({ ...DENIED, ...LET_THROUGH })) {
      const cfg = rest.find((r) => typeof r === 'object');
      const answers = runs.map(([tree, order]) => shown(hook(gate, withSettings(tree, cfg), input(tree), order)));
      assert.deepEqual(answers[1], answers[0], name);
      assert.deepEqual(answers[2], answers[0], name);
    }
    without70(plain.root);
    without70(unread.root);
    assert.deepEqual([eventsOf(unread.tree), eventsOf(ordered.tree)], [eventsOf(plain.tree), eventsOf(plain.tree)]);
  });

  test('no tool takes a task or a run, and the list of tools does not change with an order', async () => {
    const { tree } = started();
    const ask = [{ method: 'tools/list' }, { method: 'initialize' }];
    const [plain, ordered] = [await session(tree, ask), await session(tree, ask, orderFor(tree))];
    assert.deepEqual(ordered, plain);
    for (const { name, inputSchema } of plain[0].result.tools) assert.deepEqual(['task', 'run', 'order', 'round'].filter((p) => p in inputSchema.properties), [], name);
  });
});

/* ------------------------------------------------------------------- with an order: handoffs */

describe('a handoff of an ordered run', () => {
  test('is kept with its task first, and the copy in the wave is the same document', async () => {
    const { root, tree } = started();
    const [first, second, seen] = await tools(tree, [write('handoff.v3', WORK), write('handoff.v3', WORK), ['blackboard_read', { wave: 'development', full: true }]], orderFor(tree));
    assert.deepEqual([first.failed, second.failed], [false, false]);
    assert.match(first.text, /^Wrote \.emberdoor\/blackboard\/development\/test-agent\.json \(\d+ bytes/);
    assert.match(first.text, /Kept with task PRE-70 as \.emberdoor\/blackboard\/tasks\/PRE-70\/0001\.json of the main checkout, round 1\./);
    assert.match(second.text, /0002\.json of the main checkout, round 2\./);
    const kept = read(path.join(placeIn(root, 'PRE-70'), '0002.json'));
    assert.deepEqual([kept.task, kept.run, kept.round, kept.producedBy], ['PRE-70', 'run-1', 2, 'test-agent']);
    assert.equal(fs.readFileSync(copyIn(tree), 'utf8'), fs.readFileSync(path.join(placeIn(root, 'PRE-70'), '0002.json'), 'utf8'));
    assert.match(seen.text, /"run": "run-1"/);
    const { handoffs } = readTrace(tree, 'PRE-70');
    assert.deepEqual(handoffs.map((h) => [h.valid, h.handoff.run]), [[true, 'run-1'], [true, 'run-1']]);
    assert.deepEqual([...eventsOf(root), ...eventsOf(tree)].filter((e) => e.kind === 'blackboard_write').length, 2, 'one event for each');
  });

  test('a server that works on another repository keeps it with the task of the order, and the copy where it writes every wave', async () => {
    const [{ root, tree }, other] = [started(), started()];
    const [answer] = await tools(other.tree, [write('handoff.v3', WORK)], orderFor(tree));
    assert.equal(answer.failed, false);
    assert.equal(fs.readFileSync(copyIn(other.tree), 'utf8'), fs.readFileSync(path.join(placeIn(root, 'PRE-70'), '0001.json'), 'utf8'));
    assert.equal(fs.existsSync(copyIn(tree)), false);
    without70(other.root);
  });

  test('what an agent types about the task, the run or the round is replaced, with a note', async () => {
    const { root, tree } = started();
    const [answer] = await tools(tree, [write('handoff.v3', { ...WORK, task: 'PRE-71', run: 'mine', round: 9 })], orderFor(tree));
    for (const note of [/said task "PRE-71"/, /said run "mine"/, /said round 9/]) assert.match(answer.text, note);
    for (const file of [copyIn(tree), path.join(placeIn(root, 'PRE-70'), '0001.json')]) {
      const { task, run, round } = read(file);
      assert.deepEqual([task, run, round], ['PRE-70', 'run-1', 1]);
    }
  });

  test('one that is refused is counted once, delivered nowhere, and its credential is in no file and no answer', async () => {
    const { root, tree } = started();
    const answers = await tools(tree, [write('handoff.v3', { ...WORK, status: 'x' }), write('handoff.v3', { ...WORK, summary: TOKEN })], orderFor(tree));
    assert.deepEqual(answers.map((a) => a.failed), [true, true]);
    assert.match(answers[0].text, /^Rejected: .*handoff-contract[\s\S]*#\/status[\s\S]*Correct what is named/);
    assert.match(answers[1].text, /^Rejected: .*secret:github-token/);
    assert.deepEqual(stopsOf(root), ['handoff-contract handoff', 'secret:github-token handoff']);
    assert.equal(fs.existsSync(copyIn(tree)), false);
    assert.deepEqual(readTrace(tree, 'PRE-70').handoffs, []);
    assert.equal(JSON.stringify([answers, filesIn(root, /^\.git\//), filesIn(tree, /^\.git\//)]).includes(TOKEN), false);
  });

  test('a list is refused whole: one call, one handoff', async () => {
    const { root, tree } = started();
    const [answer] = await tools(tree, [write('handoff.v3', [WORK, WORK])], orderFor(tree));
    assert.deepEqual([answer.failed, /one call is one handoff/.test(answer.text)], [true, true]);
    assert.equal(fs.existsSync(copyIn(tree)), false);
    without70(root);
  });

  test('handoff.v2 is accepted as before and not kept with the task, and the answer says so; another artifact says nothing', async () => {
    const [{ root, tree }, plain] = [started(), started()];
    const calls = [write('handoff.v2', V2), write('handoff.v2', [V2], 'list'), write('approval.v1', { subject: 1 })];
    const [ordered, before] = [await tools(tree, calls, orderFor(tree)), await tools(plain.tree, calls)];
    const line = 'Not kept with the task: only a handoff.v3 is.';
    assert.deepEqual(ordered, before.map((a) => (a.failed ? a : { ...a, text: `${a.text}\n${line}` })));
    assert.equal(before[2].failed, true);
    without70(root);
  });

  test('on the branch of another task, or without a state folder: written as before, with the reason, and kept with no task', async () => {
    const root = project();
    const other = worktree(root, 'PRE-71');
    const [answer] = await tools(other, [write('handoff.v3', HANDOFF)], orderFor(other));
    assert.equal(answer.failed, false);
    assert.match(answer.text, /^Wrote [\s\S]*\nNot kept with a task: The work was ordered for PRE-70, and the branch is that of PRE-71\./);
    assert.deepEqual(read(copyIn(other)), { ...without(HANDOFF, 'schema', 'producedBy'), schema: 'handoff.v3', producedBy: 'test-agent' });
    without70(root);
    const bare = started({ state: '' });
    const [plain] = await tools(bare.tree, [write('handoff.v3', WORK)], orderFor(bare.tree));
    assert.match(plain.text, /^Wrote [\s\S]*\nNot kept with a task: The main checkout has no Emberdoor folder\./);
    assert.equal(fs.existsSync(path.join(bare.root, '.emberdoor')), false);
  });

  test('when the disk refuses the file of the task the answer is an error, and no copy is made', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, async (t) => {
    const { root, tree } = started();
    const folder = placeIn(root, 'PRE-70');
    fs.mkdirSync(folder, { recursive: true });
    fs.chmodSync(folder, 0o555);
    t.after(() => fs.chmodSync(folder, 0o755));
    const [answer] = await tools(tree, [write('handoff.v3', WORK)], orderFor(tree));
    assert.deepEqual([answer.failed, /^blackboard_write failed: /.test(answer.text)], [true, true]);
    assert.equal(fs.existsSync(copyIn(tree)), false);
  });

  test('when only the copy fails the handoff is delivered, and the answer says not to send it again', async () => {
    const { root, tree } = started();
    fs.mkdirSync(copyIn(tree), { recursive: true });
    const [answer] = await tools(tree, [write('handoff.v3', WORK)], orderFor(tree));
    assert.equal(answer.failed, false);
    assert.match(answer.text, /^Kept with task PRE-70 as [\s\S]*The copy in the wave was not written: [\s\S]*Do not send it again/);
    assert.equal(read(path.join(placeIn(root, 'PRE-70'), '0001.json')).run, 'run-1');
  });

  test('a credential in another artifact or in a fact is counted under the tool, once', async () => {
    const [{ root, tree }, plain] = [started(), started()];
    const calls = [write('handoff.v2', { ...V2, summary: TOKEN }), ['memory_write', { ...FACT, body: TOKEN }]];
    const answers = await tools(tree, calls, orderFor(tree));
    assert.deepEqual(answers, await tools(plain.tree, calls), 'the refusal is the same');
    assert.deepEqual(stopsOf(root), ['secret:github-token blackboard_write', 'secret:github-token memory_write']);
  });
});

/* ---------------------------------------------------------------------- with an order: gates */

// The hooks of the kernel are those of main, which notes no deny of an ordered run: this waits for them to do it.
describe('a gate in an ordered run', { skip: 'the hooks do not note the denies of an ordered run yet' }, () => {
  test('one line for each deny, with the gate and the tool, and nothing else', () => {
    const { root, tree } = started();
    const lines = [];
    for (const [name, [gate, input, line, cfg]] of Object.entries(DENIED)) {
      hook(gate, withSettings(tree, cfg), input(tree), orderFor(tree));
      lines.push(line);
      assert.deepEqual(stopsOf(root), lines, name);
    }
    for (const stop of fs.readFileSync(path.join(placeIn(root, 'PRE-70'), 'stops.jsonl'), 'utf8').trim().split('\n')) assert.deepEqual(Object.keys(JSON.parse(stop)), ['at', 'gate', 'what']);
  });

  test('a version of Claude Code that cannot run the protections is counted; a rule of the person, under an earlier name of the product, is not', () => {
    const { root, tree } = started();
    withSettings(tree, { runtime: { unsupported: 'block' } });
    const old = { AI_AGENT: 'claude-code_2-1-200_harness' };
    const payloads = { 'guard-bash': { tool_name: 'Monitor', tool_input: { command: 'ls' } }, 'guard-write': { tool_name: 'Write', tool_input: { file_path: path.join(tree, 'a.txt'), content: 'x' } }, 'connector-gate': { tool_name: 'mcp__acme__list', tool_input: {} } };
    for (const [gate, input] of Object.entries(payloads)) assert.equal(hook(gate, tree, input, orderFor(tree), old).status, 2, gate);
    withSettings(tree);
    const named = (product) => `mcp__plugin_${product}-core_${product}__memory_write`;
    put(path.join(tree, '.claude', 'settings.json'), JSON.stringify({ permissions: { deny: [named(PRODUCT_NAMES[0])] } }));
    assert.equal(hook('connector-gate', tree, { tool_name: named(PRODUCT_NAMES.at(-1)), tool_input: {} }, orderFor(tree)).status, 2);
    assert.deepEqual(stopsOf(root), ['runtime-unsupported Monitor', 'runtime-unsupported Write', 'runtime-unsupported mcp__acme__list']);
  });

  test('a question, an allowed call, a rule with an override and a gate that is off write nothing', () => {
    const { root, tree } = started();
    for (const [name, [gate, input, cfg]] of Object.entries(LET_THROUGH)) {
      hook(gate, withSettings(tree, cfg), input(tree), orderFor(tree));
      assert.deepEqual(stopsOf(root), [], name);
    }
    withSettings(tree);
    put(path.join(tree, '.emberdoor', 'overrides.json'), JSON.stringify({ overrides: [{ gate: 'git-push-force', reason: 'a test', expires: '2999-01-01' }] }));
    assert.equal(hook('guard-bash', tree, push, orderFor(tree)).status, 0);
    assert.deepEqual(stopsOf(root), []);
  });

  test('a call that names no tool is refused as before and is not counted', () => {
    const { root, tree } = started();
    for (const gate of ['guard-bash', 'guard-write', 'connector-gate']) assert.equal(hook(gate, tree, {}, orderFor(tree)).status, 2, gate);
    assert.deepEqual(stopsOf(root), []);
  });

  test('every place where the four gates deny notes it first, but for a rule of the person; the other hooks note nothing', () => {
    const theirs = /^if \(renamed\?\.decision === 'deny'\) decide\(/;
    assert.equal(textOf('hooks', 'connector-gate.mjs').split('\n').filter((l) => theirs.test(l)).length, 1);
    for (const gate of ['guard-bash', 'guard-write', 'connector-gate', 'stop-verify']) {
      const lines = textOf('hooks', `${gate}.mjs`).split('\n').filter((l) => !theirs.test(l));
      const places = lines.flatMap((l, i) => (/^\s*(?:if .*)?(?:decide\([^,]+, 'deny'|failClosed\()|\{ .*failClosed\(/.test(l) ? [i] : []));
      assert.ok(places.length >= 2, gate);
      for (const i of places) assert.match(lines.slice(Math.max(0, i - 2), i + 1).join('\n'), /noteDeny\(/, `${gate}.mjs:${i + 1}`);
    }
    for (const other of fs.readdirSync(path.join(CORE, 'hooks')).filter((f) => f.endsWith('.mjs') && !/^(?:guard-bash|guard-write|connector-gate|stop-verify)\./.test(f))) {
      assert.doesNotMatch(textOf('hooks', other), /task-order/, other);
    }
  });

  test('a deny in another repository that the agent has entered is counted under the task, and nothing is written there', async () => {
    const [{ root, tree }, elsewhere] = [started(), project()];
    const before = filesIn(elsewhere);
    assert.equal(hook('guard-bash', elsewhere, push, orderFor(tree)).status, 2);
    assert.deepEqual(filesIn(elsewhere), before);
    assert.deepEqual(stopsOf(root), ['git-push-force Bash']);
  });

  test('a record that cannot be written leaves the deny as it was', { skip: process.platform === 'win32' }, () => {
    const plain = started();
    const expected = shown(hook('guard-bash', plain.tree, push));
    const outside = tempDir('outside');
    const inTheWay = {
      'a folder with the name of the file': (folder) => fs.mkdirSync(path.join(folder, 'stops.jsonl'), { recursive: true }),
      'a link in the place of the folder': (folder) => { fs.mkdirSync(path.dirname(folder), { recursive: true }); fs.symlinkSync(outside, folder); },
      'a file in the place of the folder': (folder) => put(folder, 'x'),
      'a pipe-like link in the place of the file': (folder) => { fs.mkdirSync(folder, { recursive: true }); fs.symlinkSync('/dev/null', path.join(folder, 'stops.jsonl')); },
    };
    for (const [name, make] of Object.entries(inTheWay)) {
      const { root, tree } = started();
      make(placeIn(root, 'PRE-70'));
      assert.deepEqual(shown(hook('guard-bash', tree, push, orderFor(tree))), expected, name);
    }
    assert.deepEqual(fs.readdirSync(outside), []);
  });

  test('with thousands of tasks and a long record a deny stays well inside the limit of the hook', () => {
    const { root, tree } = started();
    for (let i = 0; i < 3000; i += 1) {
      fs.mkdirSync(path.join(tree, 'docs', 'tasks', `ZZ-${i}`));
      fs.mkdirSync(placeIn(root, `ZZ-${i}`), { recursive: true });
    }
    put(path.join(placeIn(root, 'PRE-70'), 'stops.jsonl'), 'x\n'.repeat(3_000_000));
    const from = performance.now();
    assert.equal(hook('guard-bash', tree, push, orderFor(tree)).status, 2);
    assert.ok(performance.now() - from < 10_000, `${Math.round(performance.now() - from)} ms`);
    assert.match(fs.readFileSync(path.join(placeIn(root, 'PRE-70'), 'stops.jsonl'), 'utf8').slice(-120), /"git-push-force","what":"Bash"/);
  });
});

/* ------------------------------------------------------------------------------ the reader */

describe('the program that reads a task', () => {
  const ask = (folder, over = {}) => readerProgram({ ask: 'trace', folder, task: 'PRE-70', ...over });

  test('answers what the library reads, and writes nothing', async () => {
    const { root, tree } = started();
    await tools(tree, [write('handoff.v3', WORK), write('handoff.v3', { ...WORK, status: 'x' })], orderFor(tree));
    const before = [filesIn(root, /^$/), filesIn(tree, /^$/)];
    const { code, err, answer } = ask(tree);
    assert.deepEqual([code, err, answer], [0, '', { format: 1, trace: readTrace(tree, 'PRE-70') }]);
    assert.deepEqual([answer.trace.state, answer.trace.handoffs.length, answer.trace.counts], ['read', 1, [{ gate: 'handoff-contract', what: 'handoff', times: 1 }]]);
    assert.deepEqual([filesIn(root, /^$/), filesIn(tree, /^$/)], before);
    assert.deepEqual([ask(root, { task: 'PRE-71' }).code, ask(root, { task: 'PRE-71' }).answer.trace.handoffs], [0, []], 'nothing yet is an answer');
    assert.equal(fs.existsSync(placeIn(root, 'PRE-71')), false);
  });

  test('what could not be looked at is never an empty list', () => {
    const { code, answer } = ask(tempDir('plain'));
    assert.deepEqual([code, answer.trace.state, answer.trace.reason], [2, 'not-read', 'no-repository']);
    assert.equal('handoffs' in answer.trace, false);
  });

  test('a question that is not one is a problem, with code 2 and one line of JSON', () => {
    const folder = tempDir('question');
    const wrong = ['', '{', '[]', 'null', { ask: 'team', folder, task: 'PRE-70' }, { ask: 'trace', task: 'PRE-70' }, { ask: 'trace', folder: 'a', task: 'PRE-70' },
      { ask: 'trace', folder: path.join(folder, 'gone'), task: 'PRE-70' }, { ask: 'trace', folder }, { ask: 'trace', folder, task: 70 }, '\u00e8'.repeat(600_000)];
    for (const question of wrong) {
      const { code, answer } = readerProgram(question);
      assert.deepEqual([code, answer.format, typeof answer.problem], [2, 1, 'string'], JSON.stringify(question).slice(0, 80));
    }
    assert.equal(readerProgram({}, ['--task']).code, 2);
  });

  test('a file put there by hand that passes its contract and holds a credential is not verified, and its text is not given', () => {
    const { root, tree } = started();
    const folder = placeIn(root, 'PRE-70');
    const kept = { ...HANDOFF, run: 'run-1' };
    put(path.join(folder, '0001.json'), JSON.stringify(kept));
    put(path.join(folder, '0002.json'), JSON.stringify({ ...kept, summary: `see ${TOKEN}` }));
    put(path.join(folder, '0003.json'), JSON.stringify({ ...kept, artifacts: [{ path: 'a.md', note: `\t${TOKEN}` }] }));
    const { answer } = ask(tree);
    assert.equal(JSON.stringify(answer).includes(TOKEN), false);
    assert.deepEqual(answer.trace.handoffs.map((h) => [h.valid, h.readable, h.handoff === null]), [[true, true, false], [false, true, true], [false, true, true]]);
    assert.match(answer.trace.handoffs[1].why.join(), /credential/);
    fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), '{"secretScan":false}');
    assert.equal(ask(tree).answer.trace.handoffs[1].valid, true, 'the same switch as when it is written');
  });
});

/* --------------------------------------------------------------------------------- the skill */

test('the skill says which contract to use and that the task, the run and the round are left out', () => {
  const skill = textOf('skills', 'handoff', 'SKILL.md');
  assert.match(skill, /`handoff\.v3`/);
  assert.match(skill, /leave out `task`, `run` and `round`/i);
  assert.match(skill, /`handoff\.v2`/);
});
