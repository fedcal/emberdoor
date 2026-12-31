/**
 * M101, D69: under context pressure a checkpoint is required before the next step, whatever the step is
 * (hooks/step-gate.mjs), and not only before the next dispatch. The shipped hook is spawned each time.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { cleanUp, compacted, denialOf, events, handoff, hook, PLUGIN, PRIVATE, project, prompt, session, temp, uses } from './fixtures/orchestration.mjs';

after(cleanUp);

const window = { context_window: { context_window_size: 1000 } };
const full = () => [prompt(), uses('Read', {}, { tokens: 850 })];
const step = (root, s, name, input = {}, over = {}) => hook('step-gate.mjs', root, {
  hook_event_name: 'PreToolUse', tool_name: name, tool_use_id: 'next', transcript_path: s.file, tool_input: input, ...window, ...over,
});
const STEPS = [
  ['Bash', { command: 'ls' }], ['Read', { file_path: 'a.md' }], ['Grep', { pattern: 'x' }], ['Edit', { file_path: 'a', old_string: 'a', new_string: 'b' }],
  ['Write', { file_path: 'a.json', content: '{}' }], ['WebFetch', { url: 'https://example.invalid' }], ['mcp__acme__list', {}], ['Skill', { skill: 'tdd' }],
  ['NotAToolYet', {}],
];
const board = (root, name = 'scout.json') => path.join(root, '.emberdoor', 'blackboard', 'w7', name);
/** The name a refusal tells the run to use. */
const nameIn = (why) => /`([^`]+-checkpoint)` as `agent`/.exec(why ?? '')?.[1];
const written = (over = {}) => JSON.stringify({ schema: 'handoff.v2', producedBy: 'scout', to: ['main'], wave: 'w7', status: 'partial', artifacts: [{ path: 'src/a.mjs' }], summary: 'Half is done.', ...over });

describe('the next step under context pressure', () => {
  test('with no configuration, any step is refused until a handoff is written, and then all are let go', () => {
    const root = project();
    const s = session(full());
    for (const [name, input] of STEPS) {
      const why = denialOf(step(root, s, name, input));
      assert.match(why ?? '', /context-checkpoint[\s\S]*85% full[\s\S]*handoff\.v2/, name);
      assert.ok(!why.includes(PRIVATE));
    }
    assert.equal(events(root, 'gate_blocked').filter((e) => e.gate === 'context-checkpoint').length, STEPS.length);
    s.add(handoff('partial', 870));
    for (const [name, input] of STEPS) assert.equal(step(root, s, name, input), null, name);
  });

  test('a subagent is held by its own context and freed by its own handoff', () => {
    const root = project();
    const s = session([prompt()]);
    s.agent('a1', 'call-1', full());
    const own = { agent_id: 'a1', agent_type: 'scout' };
    assert.ok(denialOf(step(root, s, 'Bash', { command: 'ls' }, own)));
    assert.equal(step(root, s, 'Bash', { command: 'ls' }), null, 'the one who sent it out has room');
    s.add(handoff('partial', 100));
    assert.ok(denialOf(step(root, s, 'Bash', { command: 'ls' }, own)), 'the handoff of another run does not count');
  });

  test('what writes the handoff, ends the run or asks a person is let go', () => {
    const root = project();
    const s = session(full());
    const kernel = 'mcp__plugin_emberdoor-core_emberdoor__';
    for (const [name, input] of [
      [`${kernel}blackboard_write`, { wave: 'w7', agent: 'scout', schema: 'handoff.v2', data: {} }], [`${kernel}contract_validate`, {}],
      ['ToolSearch', { query: 'select:x' }], ['Skill', { skill: 'emberdoor-core:handoff' }], ['Read', { file_path: board(root) }],
      ['SubagentHandback', { message: 'x' }], ['StructuredOutput', { result: 'x' }], ['SendMessage', { to: 'main', message: 'x' }], ['TaskStop', { task_id: 'x' }], ['AskUserQuestion', {}], ['ExitPlanMode', {}],
    ]) assert.equal(step(root, s, name, input), null, name);
    for (const name of ['Agent', 'Task']) assert.equal(step(root, s, name, { prompt: 'x' }), null, `${name} is refused by dispatch-gate, once`);
    assert.ok(denialOf(step(root, s, `${kernel}blackboard_write`, { schema: 'finding.v1', data: {} })), 'another artifact is not a checkpoint');
  });

  test('an agent without `blackboard_write` writes the handoff as a file: a valid one counts, and only on the blackboard', () => {
    const root = project();
    const s = session(full());
    const write = (file, content) => step(root, s, 'Write', { file_path: file, content });
    assert.match(denialOf(step(root, s, 'Bash', {})), /`Write`[\s\S]*blackboard/);
    assert.match(denialOf(write(board(root), written({ to: [] }))), /handoff\.v2[\s\S]*to/);
    assert.ok(denialOf(write(board(root), 'not json')));
    assert.ok(denialOf(write(path.join(root, 'w7', 'scout.json'), written())));
    assert.ok(denialOf(write(board(temp('other')), written())), 'the blackboard of another project');
    assert.ok(denialOf(write(path.join(root, '.emberdoor', 'blackboard', 'w7', '..', '..', 'config.json'), written())));
    assert.equal(write(board(root), written()), null);
    s.add(uses('Write', { file_path: board(root), content: written() }, { tokens: 860 }));
    assert.equal(step(root, s, 'Bash', { command: 'ls' }), null);
  });

  test('the handoff never replaces an artifact of another kind that the run already wrote', () => {
    const root = project();
    const s = session(full());
    fs.mkdirSync(path.dirname(board(root)), { recursive: true });
    fs.writeFileSync(board(root), JSON.stringify({ schema: 'finding.v1', producedBy: 'scout' }));
    fs.writeFileSync(board(root, 'list.json'), JSON.stringify([{ schema: 'finding.v1' }]));
    const tool = (agent) => step(root, s, 'mcp__plugin_emberdoor-core_emberdoor__blackboard_write', { wave: 'w7', agent, schema: 'handoff.v2', data: {} });
    const file = (name) => step(root, s, 'Write', { file_path: board(root, name), content: written() });
    for (const out of [tool('scout'), tool('list'), file('scout.json'), file('list.json')]) assert.match(denialOf(out) ?? '', /would replace[\s\S]*-checkpoint/);
    const own = nameIn(denialOf(tool('scout')));
    assert.equal(tool(own), null);
    assert.equal(file(`${own}.json`), null);
    fs.writeFileSync(board(root, `${own}.json`), written());
    assert.equal(tool(own), null, 'a run may write its own handoff again');
    fs.writeFileSync(board(root, `${own}.json`), JSON.stringify({ schema: 'finding.v1' }));
    assert.ok(denialOf(tool(own)), 'and nothing else than a handoff');
  });

  test('two runs of one agent in one wave get two names, and neither can replace the handoff of the other', () => {
    const root = project();
    const s = session([prompt()]);
    const runs = ['a9cb48283d407ea1a', 'a9cb48283d407ea1b', 'scout-1', 'scout-2'];
    const go = (id, name, input) => step(root, s, name, input, { agent_id: id, agent_type: 'acme:scout' });
    const names = runs.map((id, i) => {
      s.agent(id, `call-${i}`, full());
      return nameIn(denialOf(go(id, 'Bash', { command: 'ls' })));
    });
    assert.equal(new Set(names).size, runs.length, names.join(' '));
    for (const name of names) assert.match(name, /^scout-[a-z0-9]+-checkpoint$/);
    assert.ok(names[0].includes('3d407ea1a'.slice(-8)), 'a piece of the id, so that a person can tell the runs apart');
    fs.mkdirSync(path.dirname(board(root)), { recursive: true });
    fs.writeFileSync(board(root, `${names[0]}.json`), written());
    const file = (id, name) => go(id, 'Write', { file_path: board(root, `${name}.json`), content: written() });
    const tool = (id, name) => go(id, 'mcp__plugin_emberdoor-core_emberdoor__blackboard_write', { wave: 'w7', agent: name, schema: 'handoff.v2', data: {} });
    for (const write of [file, tool]) {
      assert.match(denialOf(write(runs[1], names[0])) ?? '', new RegExp(`would replace[\\s\\S]*${names[1]}`));
      assert.equal(write(runs[1], names[1]), null);
      assert.equal(write(runs[0], names[0]), null);
    }
  });

  test('the name fits the blackboard whatever the agent is called', () => {
    const root = project();
    const s = session([prompt()]);
    for (const [i, type] of ['x'.repeat(90), 'acme:', '../..', undefined].entries()) {
      s.agent(`b${i}`, `call-${i}`, full());
      const over = { agent_id: `b${i}`, agent_type: type };
      const name = nameIn(denialOf(step(root, s, 'Bash', {}, over)));
      assert.match(name, /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/);
      assert.equal(step(root, s, 'Write', { file_path: board(root, `${name}.json`), content: written() }, over), null, String(type));
    }
  });

  test('an isolated subagent without a state folder of its own writes it on the blackboard of the main checkout', () => {
    const main = project();
    fs.rmSync(path.join(main, '.git'), { recursive: true });
    const git = (...args) => assert.equal(spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd: main }).status, 0, args.join(' '));
    git('init', '-q');
    git('commit', '-q', '--allow-empty', '-m', 'x');
    git('worktree', 'add', '-q', path.join(main, 'wt'));
    const own = path.join(main, 'wt');
    const s = session([prompt()]);
    s.agent('a1', 'call-1', full());
    const go = (name, input) => step(own, s, name, input, { agent_id: 'a1', agent_type: 'scout' });
    assert.ok(denialOf(go('Bash', { command: 'ls' })));
    assert.equal(go('Write', { file_path: board(main), content: written() }), null);
  });

  test('a handoff file that could not be written does not count', () => {
    const root = project();
    const s = session([full(), uses('Write', { file_path: board(root), content: written() }, { tokens: 860, failed: true })]);
    assert.ok(denialOf(step(root, s, 'Bash', {})));
  });

  test('nothing is refused below the share, after a compaction, without a window, or before `emberdoor init`', () => {
    const go = (records, over, options) => step(project(options), session(records), 'Bash', { command: 'ls' }, over);
    assert.equal(go([prompt(), uses('Read', {}, { tokens: 700 })]), null);
    assert.equal(go([...full(), compacted()]), null);
    assert.equal(go(full(), { context_window: undefined }), null);
    assert.equal(go(full(), {}, { init: false }), null);
  });

  test('"advised", "off", `enforcement` and an unexpired override of the gate are kept', () => {
    const go = (config) => step(project({ config }), session(full()), 'Bash', { command: 'ls' });
    for (const checkpoint of ['advised', 'off']) assert.equal(go({ orchestration: { contextPressure: { checkpoint } } }), null, checkpoint);
    for (const enforcement of ['warn', 'off']) assert.equal(go({ enforcement }), null, enforcement);
    const root = project();
    fs.writeFileSync(path.join(root, '.emberdoor', 'overrides.json'), JSON.stringify({ overrides: [{ gate: 'context-checkpoint', reason: 'a long night run', expires: '2999-01-01' }] }));
    assert.equal(step(root, session(full()), 'Bash', { command: 'ls' }), null);
  });

  test('it is registered for every tool', () => {
    const { hooks } = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'hooks', 'hooks.json'), 'utf8'));
    const entry = hooks.PreToolUse.find((e) => e.hooks.some((h) => h.args.some((a) => a.endsWith('/step-gate.mjs'))));
    assert.equal(entry?.matcher, '*');
  });
});
