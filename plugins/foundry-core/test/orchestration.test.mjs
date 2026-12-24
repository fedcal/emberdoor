/**
 * M101: why a subagent stopped, and what a wave left on disk. The hook half spawns the shipped hooks
 * with a transcript written here in the shape Claude Code 2.1.358 writes; the report half reads a
 * fixture log.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { hookResult } from './hook-wire.mjs';
import { readRun, describeStop } from '../lib/subagent-stop.mjs';
import { runsOf, summariseWave } from '../lib/orchestration-report.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(HERE, '..', 'bin', 'foundry.mjs');
const PRIVATE = 'the-text-of-a-session';
const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });

function project({ init = true, config } = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-m101-')));
  roots.push(root);
  fs.mkdirSync(path.join(root, '.git'));
  if (init) fs.mkdirSync(path.join(root, '.foundry', 'metrics'), { recursive: true });
  if (config) fs.writeFileSync(path.join(root, '.foundry', 'config.json'), JSON.stringify(config));
  return root;
}

/* The records of a transcript: one reply per `n`, a tool call, its result, a closing text, an error. */
let serial = 0;
const reply = (block, id = `msg-${serial += 1}`) => ({ type: 'assistant', message: { id, content: [block] } });
const says = (id) => reply({ type: 'text', text: PRIVATE }, id);
const uses = (name, input = {}, { failed = false } = {}) => {
  const id = `tool-${serial += 1}`;
  return [reply({ type: 'tool_use', id, name, input }), { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: failed, content: PRIVATE }] } }];
};
const apiError = () => ({ type: 'assistant', isApiErrorMessage: true, message: { id: 'synthetic', content: [{ type: 'text', text: 'API Error' }] } });
const handoff = (status) => uses('mcp__plugin_foundry-core_foundry__blackboard_write', { wave: 'w7', agent: 'scout', schema: 'handoff.v2', data: { status } });

function transcript(root, records) {
  const file = path.join(root, `agent-${serial += 1}.jsonl`);
  fs.writeFileSync(file, records.flat().map((r) => JSON.stringify(r)).join('\n'));
  return file;
}
const hook = (script, root, input) => hookResult(spawnSync(process.execPath, [path.join(HERE, '..', 'hooks', script)], { cwd: root, encoding: 'utf8', input: JSON.stringify({ cwd: root, session_id: 'session-1', agent_id: 'a1', agent_type: 'scout', ...input }) }), script);
const events = (root, kind) => { const f = path.join(root, '.foundry', 'metrics', 'events.jsonl'); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((e) => e.kind === kind) : []; };

describe('subagent_return says why the subagent stopped', () => {
  const stop = (records, input = {}) => {
    const root = project();
    hook('subagent-firewall.mjs', root, { hook_event_name: 'SubagentStop', agent_transcript_path: transcript(root, records), last_assistant_message: '', ...input });
    const [event] = events(root, 'subagent_return');
    assert.ok(event, 'the return is recorded');
    assert.ok(!JSON.stringify(event).includes(PRIVATE), 'no text of the transcript is recorded');
    return event;
  };
  const facts = ({ stopReason, replies, artifactWritten }) => ({ stopReason, replies, artifactWritten });

  test('completed, with a closing text', () => {
    assert.deepEqual(facts(stop([uses('Read'), says()], { last_assistant_message: 'Done.' })), { stopReason: 'completed', replies: 2, artifactWritten: false });
  });

  test('completed, with the report handed over and no closing text', () => {
    assert.equal(stop([uses('Read'), uses('SubagentHandback', { message: PRIVATE })]).stopReason, 'completed');
  });

  test('cut-off: in the middle of its work, with what it had committed', () => {
    assert.deepEqual(facts(stop([uses('Read'), uses('Read'), uses('Bash', { command: 'git commit -m x' })])), { stopReason: 'cut-off', replies: 3, artifactWritten: true });
  });

  test('error: the last thing is an API error', () => {
    assert.equal(stop([uses('Read'), apiError()]).stopReason, 'error');
  });

  test('unknown, never completed, when its transcript cannot be read', () => {
    const unread = stop([], { agent_transcript_path: '/nowhere/agent.jsonl', last_assistant_message: 'All done.' });
    assert.equal(unread.stopReason, 'unknown');
    assert.equal('artifactWritten' in unread, false, 'a fact that was not read is absent, not false');
  });

  test('a write that was refused, and a failed commit, leave nothing on disk', () => {
    assert.equal(stop([uses('blackboard_write', { wave: 'w7' }, { failed: true }), uses('Bash', { command: 'git commit -m x' }, { failed: true }), says()]).artifactWritten, false);
    const kept = stop([handoff('partial'), uses('Read')]);
    assert.deepEqual([kept.artifactWritten, kept.wave, kept.handoff], [true, 'w7', 'partial']);
  });

  test('a reply split over several records is one reply, and a cut last line is not an error', () => {
    const root = project();
    const file = transcript(root, [says('m1'), reply({ type: 'tool_use', id: 't', name: 'Read', input: {} }, 'm1')]);
    fs.appendFileSync(file, '\n{"type":"assist');
    assert.deepEqual([readRun(file).replies, readRun(file).end], [1, 'work']);
    assert.equal(readRun(root), null);
  });

  test('a payload of the wrong type is recorded as unknown', () => {
    assert.deepEqual(describeStop({ agent_type: 5, agent_id: {}, agent_transcript_path: 7 }), { stopReason: 'unknown' });
  });

  test('a start is recorded with the same id; neither hook writes anything before foundry init or under "off"', () => {
    const on = project();
    hook('lateral-inject.mjs', on, { hook_event_name: 'SubagentStart' });
    assert.deepEqual(events(on, 'subagent_start').map(({ agent, agentId, session }) => [agent, agentId, session]), [['scout', 'a1', 'session-1']]);
    const off = project({ config: { enforcement: 'off' } });
    const none = project({ init: false });
    for (const root of [off, none]) {
      hook('lateral-inject.mjs', root, { hook_event_name: 'SubagentStart' });
      hook('subagent-firewall.mjs', root, { hook_event_name: 'SubagentStop' });
    }
    assert.equal(events(off, 'subagent_start').length + events(off, 'subagent_return').length, 0);
    assert.equal(fs.existsSync(path.join(none, '.foundry')), false);
  });
});

describe('foundry orchestration report', () => {
  const start = (agentId, agent = 'scout', session = 's1') => ({ kind: 'subagent_start', agent, agentId, session });
  const end = (agentId, stopReason, over = {}) => ({ kind: 'subagent_return', agent: 'scout', agentId, session: 's1', tokens: 10, replies: 10, stopReason, artifactWritten: false, ...over });
  // Wave w1: a1 done with a commit, a2 cut off with a partial handoff, a3 takes it up, a4 lost to an
  // error, a5 never returned. Wave w2, another session: b1 returned before the reason was kept.
  const LOG = [
    start('a1'), end('a1', 'completed', { artifactWritten: true, wave: 'w1' }),
    start('a2'), end('a2', 'cut-off', { artifactWritten: true, handoff: 'partial', replies: 40 }),
    start('a4'), end('a4', 'error'), start('a5'),
    start('a3'), end('a3', 'completed', { artifactWritten: true, replies: 12 }),
    { kind: 'gate_blocked', gate: 'db-drop' }, { kind: 'subagent_return', agent: 'old', tokens: 5, wave: 'w2' },
  ];
  const withLog = (records) => { const root = project(); fs.writeFileSync(path.join(root, '.foundry', 'metrics', 'events.jsonl'), `${records.map((r) => (typeof r === 'string' ? r : JSON.stringify(r))).join('\n')}\n`); return root; };
  const report = (root, ...args) => spawnSync(process.execPath, [CLI, 'orchestration', ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, FOUNDRY_PROJECT_DIR: root } });

  test('prints the three rates of a wave, each with its two numbers', () => {
    const r = report(withLog(LOG), 'report');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /wave w1: 5 subagent\(s\)\n {2}durable output {2}3 of 5 \(60%\)\n {2}cut off {9}1 of 5 \(20%\)\n {2}salvage {9}1 of 2 \(50%\)/);
    assert.match(r.stdout, /no return {7}1:/);
    assert.match(r.stdout, /wave w2[\s\S]*not recorded {4}1/);
    assert.match(r.stdout, /scout: 4 run\(s\), median 10, p90 40, most 40, cut off 1/);
    assert.match(r.stdout, /turn limit: not measured/);
  });

  test('work taken up again in as many replies, by another agent or without a handoff is not salvaged', () => {
    const wave = (over, first = {}) => summariseWave('w1', runsOf([
      end('a', 'cut-off', { wave: 'w1', handoff: 'partial', replies: 40, ...first }), end('b', 'completed', { wave: 'w1', replies: 12, ...over }),
    ].map((e) => JSON.stringify(e)))).salvaged;
    assert.equal(wave({}), 1);
    assert.equal(wave({ replies: 40 }), 0);
    assert.equal(wave({ agent: 'other' }), 0);
    assert.equal(wave({ stopReason: 'error' }), 0);
    assert.equal(wave({}, { handoff: undefined }), 0);
  });

  test('a resumed subagent is one subagent, and its last return counts', () => {
    const [run, ...others] = runsOf([start('a'), end('a', 'cut-off', { artifactWritten: true }), start('a'), end('a', 'completed')].map((e) => JSON.stringify(e)));
    assert.equal(others.length, 0);
    assert.deepEqual([run.stopReason, run.durable], ['completed', true]);
  });

  test('the summary of a context compaction is not a subagent', () => {
    assert.deepEqual(runsOf([{ kind: 'subagent_return', agent: '', tokens: 900 }, { kind: 'subagent_return', tokens: 900 }, { kind: 'subagent_return', agent: 'none', tokens: 900 }].map((e) => JSON.stringify(e))), []);
  });

  test('two waves in one session are not mixed with work that names none', () => {
    const runs = runsOf([end('a', 'completed', { wave: 'w1' }), end('b', 'completed', { wave: 'w2' }), end('c', 'completed')].map((e) => JSON.stringify(e)));
    assert.deepEqual(runs.map((r) => r.wave), ['w1', 'w2', 'session s1']);
  });

  test('could not measure: no log, no subagent, no reason recorded, an unknown wave', () => {
    assert.equal(report(project(), 'report').status, 2);
    for (const log of [[{ kind: 'gate_blocked', gate: 'db-drop' }], [{ kind: 'subagent_return', agent: 'old', tokens: 5 }]]) assert.equal(report(withLog(log), 'report').status, 2);
    assert.equal(report(withLog(LOG), 'report', '--wave', 'w9').status, 2);
    assert.equal(report(withLog(LOG), 'nonsense').status, 1);
  });

  test('a hostile log puts nothing of its own on the screen', () => {
    const r = report(withLog([...LOG, 'not json', end('x', 'completed', { agent: '\u001b[31mred /Users/someone', wave: '../../etc' })]), 'report');
    assert.equal(r.status, 0);
    assert.ok(!/\u001b|someone|etc/.test(r.stdout), r.stdout);
    assert.match(r.stdout, /\(unnamed\)/);
  });

  test('--json carries the same numbers', () => {
    const { waves } = JSON.parse(report(withLog(LOG), 'report', '--wave', 'w1', '--json').stdout);
    assert.deepEqual([waves[0].durable, waves[0].cutOff, waves[0].turnLimit, waves[0].salvaged, waves[0].interrupted], [3, 1, null, 1, 2]);
  });
});
