/**
 * M101: why a subagent stopped, and what a wave left on disk. The hook half spawns the shipped hooks
 * with transcripts written here in the shape Claude Code 2.1.358 writes; the report half reads a
 * fixture log.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from './bounded-spawn.mjs';
import { hookResult } from './hook-wire.mjs';
import { advance, declaredTurns } from '../lib/orchestration/run.mjs';
import { describeStop, mainCheckout } from '../lib/orchestration/stops.mjs';
import { runsOf, summariseWave } from '../lib/orchestration/report.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(HERE, '..', 'bin', 'emberdoor.mjs');
const PRIVATE = 'the-text-of-a-session';
const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });

const temp = (name) => { const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `emberdoor-m101-${name}-`))); made.push(d); return d; };
function project({ init = true, config } = {}) {
  const root = temp('project');
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, '.claude', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(root, '.claude', 'agents', 'scout.md'), '---\nname: scout\ndescription: x\nmaxTurns: 3\n---\nbody\n');
  if (init) fs.mkdirSync(path.join(root, '.emberdoor', 'metrics'), { recursive: true });
  if (config) fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify(config));
  return root;
}

/* The records of a transcript. */
let serial = 0;
const next = (p) => `${p}-${serial += 1}`;
const prompt = (extra = {}) => ({ type: 'user', message: { role: 'user', content: PRIVATE }, ...extra });
const resumed = () => prompt({ isMeta: true, origin: { kind: 'coordinator' } });
const reply = (block, id = next('msg')) => ({ type: 'assistant', message: { id, content: [block] } });
const says = (id) => reply({ type: 'text', text: PRIVATE }, id);
const uses = (name, input = {}, { failed = false } = {}) => {
  const id = next('tool');
  return [reply({ type: 'tool_use', id, name, input }), { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: failed, content: PRIVATE }] } }];
};
const apiError = () => ({ type: 'assistant', isApiErrorMessage: true, message: { id: 'synthetic', content: [{ type: 'text', text: 'API Error' }] } });
const handoff = (status) => uses('mcp__plugin_emberdoor-core_emberdoor__blackboard_write', { wave: 'w7', agent: 'scout', schema: 'handoff.v2', data: { status } });
const notice = (agentId, about) => ({ type: 'user', origin: { kind: 'task-notification', producer: 'session-task', ...about }, message: { role: 'user', content: `<task-notification>\n<task-id>${agentId}</task-id>\n${PRIVATE}</task-notification>` } });
const queued = (agentId, about) => ({ type: 'attachment', attachment: { type: 'queued_command', prompt: `<task-id>${agentId}</task-id>`, origin: { kind: 'task-notification', ...about } } });

const lines = (records) => `${records.flat().map((r) => JSON.stringify(r)).join('\n')}\n`;
function transcript(records) {
  const file = path.join(temp('transcript'), 'agent-a1.jsonl');
  fs.writeFileSync(file, lines(records));
  return file;
}
/** A parent's transcript with the ones of its subagents beside it, as the runtime keeps them. */
function session(parent, agents) {
  const dir = temp('session');
  const file = path.join(dir, 'session-1.jsonl');
  fs.writeFileSync(file, lines(parent));
  fs.mkdirSync(path.join(dir, 'session-1', 'subagents'), { recursive: true });
  for (const [id, records] of Object.entries(agents)) {
    fs.writeFileSync(path.join(dir, 'session-1', 'subagents', `agent-${id}.jsonl`), lines(records));
    fs.writeFileSync(path.join(dir, 'session-1', 'subagents', `agent-${id}.meta.json`), JSON.stringify({ agentType: 'scout', toolUseId: 't' }));
  }
  return file;
}
const hook = (script, cwd, input) => hookResult(spawnSync(process.execPath, [path.join(HERE, '..', 'hooks', script)], {
  cwd, encoding: 'utf8', input: JSON.stringify({ cwd, session_id: 'session-1', ...input }),
}), script);
const stopOf = (cwd, input) => hook('subagent-firewall.mjs', cwd, { hook_event_name: 'SubagentStop', agent_id: 'a1', agent_type: 'scout', last_assistant_message: '', ...input });
function events(root, kind) {
  const f = path.join(root, '.emberdoor', 'metrics', 'events.jsonl');
  const text = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
  assert.ok(!text.includes(PRIVATE), 'no text of a transcript is recorded');
  return text.split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.kind === kind);
}
const facts = ({ stopReason, turns, maxTurns, artifactWritten }) => ({ stopReason, turns, maxTurns, artifactWritten });

describe('subagent_return says why the subagent stopped', () => {
  const stop = (records, input = {}) => {
    const root = project();
    hook('lateral-inject.mjs', root, { hook_event_name: 'SubagentStart', agent_id: 'a1', agent_type: 'scout' });
    stopOf(root, { agent_transcript_path: transcript([prompt(), ...records]), ...input });
    const [event, ...more] = events(root, 'subagent_return');
    assert.ok(event, 'the return is recorded');
    assert.equal(more.length, 0);
    return event;
  };

  test('completed: with a closing text, or with its report and no closing text', () => {
    assert.deepEqual(facts(stop([uses('Read'), says()], { last_assistant_message: 'Done.' })), { stopReason: 'completed', turns: 2, maxTurns: 3, artifactWritten: false });
    assert.equal(stop([uses('Read'), uses('SubagentHandback', { message: PRIVATE })]).stopReason, 'completed');
    assert.equal(stop([uses('Read'), uses('Read'), says()]).stopReason, 'completed', 'it used its last turn to finish');
  });

  test('turn-limit: in the middle of its work, at the limit it declares, with what it had written down', () => {
    assert.deepEqual(facts(stop([uses('Read'), uses('Read'), handoff('partial')])), { stopReason: 'turn-limit', turns: 3, maxTurns: 3, artifactWritten: true });
  });

  test('cut-off: in the middle of its work below its limit, or with no limit known', () => {
    assert.equal(stop([uses('Read')]).stopReason, 'cut-off');
    const unknown = stop([uses('Read'), uses('Read'), uses('Read'), uses('Read')], { agent_type: 'nobody' });
    assert.deepEqual([unknown.stopReason, unknown.maxTurns], ['cut-off', null]);
  });

  test('error: the last thing is an API error', () => {
    assert.deepEqual(facts(stop([uses('Read'), apiError()])), { stopReason: 'error', turns: 1, maxTurns: 3, artifactWritten: false });
  });

  test('unknown, never completed, when its transcript cannot be read', () => {
    const unread = stop([], { agent_transcript_path: '/nowhere/agent.jsonl', last_assistant_message: 'All done.' });
    assert.equal(unread.stopReason, 'unknown');
    assert.equal('artifactWritten' in unread, false, 'a fact that was not read is absent, not false');
    assert.deepEqual(describeStop({ agent_type: 5, agent_id: {}, agent_transcript_path: 7 }), { maxTurns: null, stopReason: 'unknown' });
  });

  test('a refused write and a failed commit leave nothing on disk', () => {
    assert.equal(stop([uses('blackboard_write', { wave: 'w7' }, { failed: true }), uses('Bash', { command: 'git commit -m x' }, { failed: true }), says()]).artifactWritten, false);
    const kept = stop([handoff('partial'), uses('Read')]);
    assert.deepEqual([kept.artifactWritten, kept.wave, kept.handoff], [true, 'w7', 'partial']);
  });

  test('a start is recorded with the same id; nothing before emberdoor init or under "off"', () => {
    const on = project();
    hook('lateral-inject.mjs', on, { hook_event_name: 'SubagentStart', agent_id: 'a1', agent_type: 'scout' });
    assert.deepEqual(events(on, 'subagent_start').map(({ agent, agentId, session: s }) => [agent, agentId, s]), [['scout', 'a1', 'session-1']]);
    const off = project({ config: { enforcement: 'off' } });
    const none = project({ init: false });
    const parent = session([notice('a1', { turnLimit: { turns: 3 } })], { a1: [prompt()] });
    for (const root of [off, none]) {
      hook('lateral-inject.mjs', root, { hook_event_name: 'SubagentStart', agent_id: 'a1', agent_type: 'scout' });
      stopOf(root, {});
      hook('subagent-ledger.mjs', root, { hook_event_name: 'Stop', transcript_path: parent });
    }
    assert.equal(events(off, 'subagent_start').length + events(off, 'subagent_return').length, 0);
    assert.equal(fs.existsSync(path.join(none, '.emberdoor')), false);
  });
});

describe('the turns of a run', () => {
  test('start again from zero when the agent is sent a message, and not at a note or a summary', () => {
    const file = transcript([prompt(), uses('Read'), uses('Read'), resumed(), uses('Read'), prompt({ isMeta: true }), { ...prompt(), isCompactSummary: true }, uses('Read')]);
    const run = advance(file);
    assert.deepEqual([run.turns, run.starts, run.end], [2, 2, 'work']);
  });

  test('a reply split over records is one turn, and a line cut short is read when it is whole', () => {
    const file = transcript([prompt(), says('m1'), reply({ type: 'tool_use', id: 't', name: 'Read', input: {} }, 'm1')]);
    const last = JSON.stringify(says('m2'));
    fs.appendFileSync(file, last.slice(0, 20));
    const before = advance(file);
    assert.deepEqual([before.turns, before.end], [1, 'work']);
    fs.appendFileSync(file, `${last.slice(20)}\n`);
    const later = advance(file, before);
    assert.deepEqual([later.turns, later.end], [2, 'text']);
    const { pending: a, ...grown } = later;
    const { pending: b, ...whole } = advance(file);
    assert.deepEqual(grown, whole, 'read in pieces or at once, the same');
    assert.equal(before.turns, 1, 'the state handed in is not changed');
  });

  test('null for a folder, a missing file and one that shrank', () => {
    assert.equal(advance(os.tmpdir()), null);
    assert.equal(advance('/nowhere/x.jsonl'), null);
    const file = transcript([prompt(), says()]);
    const run = advance(file);
    fs.writeFileSync(file, '');
    assert.equal(advance(file, run), null);
  });

  test('the limit of a shipped agent is read from its own file', () => {
    assert.equal(declaredTurns('emberdoor-core:memory-curator') > 0, true);
    assert.equal(declaredTurns('another-plugin:nobody'), null);
    assert.equal(declaredTurns('../../etc/passwd'), null);
  });
});

describe('an agent the runtime stopped is recorded from the notice its parent got', () => {
  const run = (parent, root) => hook('subagent-ledger.mjs', root, { hook_event_name: 'Stop', transcript_path: parent });

  test('turn-limit with the figure of the runtime, and error, both with what was on disk', () => {
    const root = project();
    const parent = session([
      prompt(), queued('a1', { turnLimit: { turns: 80, note: PRIVATE } }), notice('a1', { turnLimit: { turns: 80, note: PRIVATE } }), notice('b2', { failure: { message: PRIVATE } }), notice('c3', {}),
    ], { a1: [prompt(), handoff('partial'), uses('Read')], b2: [prompt(), uses('Read'), apiError()], c3: [prompt(), says()] });
    assert.equal(run(parent, root), null, 'it prints nothing');
    const found = events(root, 'subagent_return').map((e) => ({ id: e.agentId, agent: e.agent, ...facts(e), handoff: e.handoff }));
    assert.deepEqual(found, [
      { id: 'a1', agent: 'scout', stopReason: 'turn-limit', turns: 80, maxTurns: 80, artifactWritten: true, handoff: 'partial' },
      { id: 'b2', agent: 'scout', stopReason: 'error', turns: 1, maxTurns: 3, artifactWritten: false, handoff: undefined },
    ]);
  });

  test('a notice is recorded once: the next stop reads only what is new', () => {
    const root = project();
    const parent = session([notice('a1', { turnLimit: { turns: 3 } })], { a1: [prompt(), uses('Read')] });
    run(parent, root);
    run(parent, root);
    assert.equal(events(root, 'subagent_return').length, 1);
    fs.appendFileSync(parent, lines([notice('a1', { turnLimit: { turns: 3 } })]));
    run(parent, root);
    assert.equal(events(root, 'subagent_return').length, 2);
  });

  test('a person who types a notice makes none', () => {
    const root = project();
    const typed = prompt({ message: { role: 'user', content: '<task-id>a1</task-id> stopped at its 80-turn limit' } });
    run(session([typed], { a1: [prompt()] }), root);
    assert.equal(events(root, 'subagent_return').length, 0);
  });

  test('an unreadable or missing transcript is no record and no failure', () => {
    const root = project();
    assert.equal(run('/nowhere/session.jsonl', root), null);
    assert.equal(run(undefined, root), null);
    assert.equal(events(root, 'subagent_return').length, 0);
  });
});

describe('what an agent did in a linked worktree is recorded in the main checkout', () => {
  test('the log survives the worktree, and a hand-written .git file moves nothing', () => {
    const root = temp('main');
    const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: root, encoding: 'utf8' });
    git('init', '-q');
    git('commit', '-q', '--allow-empty', '-m', 'x');
    fs.mkdirSync(path.join(root, '.emberdoor', 'metrics'), { recursive: true });
    const wt = path.join(root, '.claude', 'worktrees', 'agent-a1');
    git('worktree', 'add', '-q', wt);
    fs.mkdirSync(path.join(wt, '.emberdoor'), { recursive: true });
    assert.equal(fs.realpathSync(mainCheckout(wt)), root);
    stopOf(wt, { agent_transcript_path: transcript([prompt(), says()]) });
    assert.equal(events(root, 'subagent_return').length, 1);
    assert.equal(events(wt, 'subagent_return').length, 0);

    const fake = temp('fake');
    fs.writeFileSync(path.join(fake, '.git'), `gitdir: ${path.join(root, '.git', 'worktrees', 'agent-a1')}\n`);
    assert.equal(mainCheckout(fake), fake);
  });
});

describe('emberdoor orchestration report', () => {
  const start = (agentId, agent = 'scout', s = 's1') => ({ kind: 'subagent_start', agent, agentId, session: s });
  const end = (agentId, stopReason, over = {}) => ({ kind: 'subagent_return', agent: 'scout', agentId, session: 's1', turns: 10, maxTurns: 40, stopReason, artifactWritten: false, ...over });
  // Wave w1: a1 done with a commit; a2 stopped at its limit with a partial handoff, a3 takes it up;
  // a4 lost to an error; a5 never returned; a6 stopped at its limit, resumed and done. Wave w2 is
  // another session, from before the reason was kept.
  const LOG = [
    start('a1'), end('a1', 'completed', { artifactWritten: true, wave: 'w1' }),
    start('a2'), end('a2', 'turn-limit', { artifactWritten: true, handoff: 'partial', turns: 40 }),
    start('a4'), end('a4', 'error'), start('a5'),
    start('a3'), end('a3', 'completed', { artifactWritten: true, turns: 12 }),
    start('a6'), end('a6', 'turn-limit', { turns: 40 }), end('a6', 'completed', { turns: 5 }),
    { kind: 'gate_blocked', gate: 'db-drop' }, { kind: 'subagent_return', agent: 'old', tokens: 5, wave: 'w2' },
  ];
  const withLog = (records) => {
    const root = project();
    fs.writeFileSync(path.join(root, '.emberdoor', 'metrics', 'events.jsonl'), `${records.map((r) => (typeof r === 'string' ? r : JSON.stringify(r))).join('\n')}\n`);
    return root;
  };
  const report = (root, ...args) => spawnSync(process.execPath, [CLI, 'orchestration', ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, EMBERDOOR_PROJECT_DIR: root } });

  test('prints the three rates of a wave, each with its two numbers', () => {
    const r = report(withLog(LOG), 'report');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /wave w1: 6 subagent\(s\)\n {2}durable output {2}3 of 6 \(50%\)\n {2}turn limit {6}2 of 6 \(33%\)\n {2}salvage {9}0 of 2 \(0%\); 1 not known and left out/, 'this log names no commit and no artifact, so none is counted as saved');
    assert.match(r.stdout, /1 more finished after the stop and left nothing of its own on disk\n.*1 more finished after the stop; whether its work is there is not known/);
    assert.match(r.stdout, /no return {7}1:/);
    assert.match(r.stdout, /wave w2[\s\S]*not recorded {4}1/);
    assert.match(r.stdout, /scout: 5 run\(s\), median 10, p90 40, most 40, limit 40, stopped at it 2/);
  });

  test('work taken up in as many turns, by another type of agent or with no handoff is not salvaged', () => {
    const salvaged = (over, first = {}) => summariseWave('w1', runsOf([
      end('a', 'cut-off', { wave: 'w1', handoff: 'partial', turns: 40, ...first }), end('b', 'completed', { wave: 'w1', turns: 12, ...over }),
    ].map((e) => JSON.stringify(e))), () => ({ state: 'there' })).salvaged;
    assert.equal(salvaged({}), 1);
    assert.equal(salvaged({ turns: 40 }), 0);
    assert.equal(salvaged({ agent: 'other' }), 0);
    assert.equal(salvaged({ stopReason: 'error' }), 0);
    assert.equal(salvaged({}, { handoff: undefined }), 0);
  });

  test('two waves in one session are not mixed with work that names none; a compaction is no subagent', () => {
    const runs = runsOf([end('a', 'completed', { wave: 'w1' }), end('b', 'completed', { wave: 'w2' }), end('c', 'completed'), { kind: 'subagent_return', agent: '', tokens: 900 }, { kind: 'subagent_return', agent: 'none' }].map((e) => JSON.stringify(e)));
    assert.deepEqual(runs.map((r) => r.wave), ['w1', 'w2', 'session s1']);
  });

  test('could not measure: no log, no subagent, no reason recorded, an unknown wave; usage is 1', () => {
    assert.equal(report(project(), 'report').status, 2);
    for (const log of [[{ kind: 'gate_blocked', gate: 'db-drop' }], [{ kind: 'subagent_return', agent: 'old', tokens: 5 }]]) assert.equal(report(withLog(log), 'report').status, 2);
    assert.equal(report(withLog(LOG), 'report', '--wave', 'w9').status, 2);
    for (const args of [['nonsense'], [], ['report', '--wave'], ['report', 'x'], ['constructor']]) assert.equal(report(withLog(LOG), ...args).status, 1, args.join(' '));
  });

  test('a hostile log puts nothing of its own on the screen', () => {
    const r = report(withLog([...LOG, 'not json', '[]', end('x', 'completed', { agent: '\u001b[31mred /Users/someone', wave: '../../etc' })]), 'report');
    assert.equal(r.status, 0, r.stderr);
    assert.ok(!/\u001b|someone|etc/.test(r.stdout), r.stdout);
    assert.match(r.stdout, /\(unnamed\)/);
  });

  test('--json carries the same numbers', () => {
    const { waves } = JSON.parse(report(withLog(LOG), 'report', '--wave', 'w1', '--json').stdout);
    assert.deepEqual([waves[0].durable, waves[0].turnLimit, waves[0].notChecked, waves[0].interrupted], [3, 2, 1, 3]);
  });
});
