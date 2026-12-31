/**
 * M101, review of 2026-12-31: what is counted from the disk and from git and not from the order of a log,
 * an isolated subagent whose project does not commit its state folder, and loops with a damaged journal.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { spawnSync } from './bounded-spawn.mjs';
import {
  cleanUp, contextOf, events, hook, lines, notice, PLUGIN, prompt, resumed, says, session, temp, uses,
} from './fixtures/orchestration.mjs';
import { orchestrationReport } from '../lib/orchestration/report.mjs';

after(cleanUp);

const CLI = path.join(PLUGIN, 'bin', 'emberdoor.mjs');
const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, encoding: 'utf8' }).trim();
const state = (root, ...parts) => path.join(root, '.emberdoor', ...parts);
const cli = (root, ...args) => spawnSync(process.execPath, [CLI, 'orchestration', ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, EMBERDOOR_PROJECT_DIR: root } });

function repository({ init = true } = {}) {
  const root = temp('repo');
  git(root, 'init', '-q');
  git(root, 'commit', '-q', '--allow-empty', '-m', 'x');
  if (init) fs.mkdirSync(state(root, 'metrics'), { recursive: true });
  fs.mkdirSync(path.join(root, '.claude', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(root, '.claude', 'agents', 'scout.md'), '---\nname: scout\ndescription: x\nmaxTurns: 10\n---\nbody\n');
  return root;
}
const at = (minute, record) => ({ ...record, timestamp: `2026-12-31T10:${String(minute).padStart(2, '0')}:00.000Z` });
const timed = (minute, records) => [records].flat(3).map((r) => at(minute, r));
/** A commit as the transcript holds it: with the line git prints, or quiet. */
function commit(root, { quiet = false } = {}) {
  git(root, 'commit', '-q', '--allow-empty', '-m', 'work');
  const id = git(root, 'rev-parse', '--short', 'HEAD');
  const [call, result] = uses('Bash', { command: 'git commit -m work' });
  return [call, { ...result, cwd: root, message: { content: [{ ...result.message.content[0], content: quiet ? '' : `[main ${id}] work\n 1 file changed` }] } }];
}
const report = (root) => { const r = orchestrationReport(root, { json: true }); assert.equal(r.code, 0, r.text); return JSON.parse(r.text).waves[0]; };

/** The agent a1 was stopped at its limit at 10:05, was sent a message, and completed at 10:09, before its parent stopped. */
function salvagedRun(root, work, { finishes = true } = {}) {
  const s = session([prompt(), at(5, notice('a1', { turnLimit: { turns: 10 } }))]);
  const own = s.agent('a1', 'call-1', [timed(1, [prompt()]), timed(3, work), ...(finishes ? [at(6, resumed()), at(9, says())] : [])]);
  const base = { agent_id: 'a1', agent_type: 'scout', transcript_path: s.file };
  if (finishes) hook('subagent-firewall.mjs', root, { hook_event_name: 'SubagentStop', agent_transcript_path: own, last_assistant_message: 'done', ...base });
  const stop = () => hook('subagent-ledger.mjs', root, { hook_event_name: 'Stop', transcript_path: s.file });
  stop();
  return { s, stop };
}

describe('salvaged work', () => {
  test('counts when the agent finished before its parent stopped, and again when the notice is recorded twice', () => {
    const root = repository();
    const { stop } = salvagedRun(root, commit(root));
    assert.deepEqual([report(root).interrupted, report(root).salvaged, report(root).ended.completed], [1, 1, 1]);
    fs.rmSync(state(root, 'scratch', 'session-1', 'subagent-ledger.json'));
    stop();
    assert.ok(events(root, 'subagent_return').filter((e) => e.stopReason === 'turn-limit').length >= 2);
    assert.deepEqual([report(root).interrupted, report(root).salvaged, report(root).ended.completed], [1, 1, 1]);
  });

  test('is looked for in git: a quiet commit is found, a commit that is on no branch any more is not', () => {
    const root = repository();
    salvagedRun(root, commit(root, { quiet: true }));
    assert.equal(report(root).salvaged, 1);
    git(root, 'reset', '-q', '--hard', 'HEAD~1');
    assert.deepEqual([report(root).salvaged, report(root).lost], [0, 1]);
  });

  test('is looked for on the blackboard, and an agent that finished with nothing on disk is said, not counted', () => {
    const root = repository();
    const write = uses('mcp__plugin_emberdoor-core_emberdoor__blackboard_write', { wave: 'w7', agent: 'scout-one', schema: 'handoff.v2', data: { status: 'partial' } });
    salvagedRun(root, write);
    assert.deepEqual([report(root).salvaged, report(root).lost], [0, 1]);
    fs.mkdirSync(state(root, 'blackboard', 'w7'), { recursive: true });
    fs.writeFileSync(state(root, 'blackboard', 'w7', 'scout-one.json'), '{}');
    assert.equal(report(root).salvaged, 1);
    const none = repository();
    salvagedRun(none, uses('Read'));
    assert.deepEqual([report(none).salvaged, report(none).nothingLeft], [0, 1]);
    assert.match(cli(none, 'report').stdout, /finished after the stop and left nothing on disk/);
  });

  test('is not counted when nobody finished it', () => {
    const root = repository();
    salvagedRun(root, commit(root), { finishes: false });
    assert.deepEqual([report(root).interrupted, report(root).salvaged], [1, 0]);
  });
});

describe('an isolated subagent whose project does not commit its state folder', () => {
  test('gets the turn note and the report of files outside its worktree, kept in the main checkout', () => {
    const main = repository();
    fs.writeFileSync(path.join(main, '.gitignore'), '.emberdoor/\n');
    const tree = path.join(main, '.claude', 'worktrees', 'agent-a1');
    git(main, 'worktree', 'add', '-q', tree);
    assert.ok(!fs.existsSync(state(tree)));
    const s = session();
    s.agent('a1', 'call-1', [prompt(), ...Array.from({ length: 7 }, () => uses('Read'))]);
    const outside = path.join(main, 'shared.txt');
    fs.writeFileSync(outside, 'x');
    const said = contextOf(hook('turn-watch.mjs', tree, {
      hook_event_name: 'PostToolBatch', transcript_path: s.file, agent_id: 'a1', agent_type: 'scout', tool_calls: [{ tool_name: 'Write', tool_input: { file_path: outside } }],
    }));
    assert.match(said ?? '', /7 of the 10 turns/);
    assert.match(said, /changed files outside it[\s\S]*shared\.txt/);
    assert.ok(!fs.existsSync(state(tree)), 'nothing is created in the worktree');
    assert.equal(events(main, 'worktree_escape').length, 1);
  });

  test('a repository that was never initialised stays silent and stays as it is', () => {
    const main = repository({ init: false });
    const s = session();
    s.agent('a1', 'call-1', [prompt(), ...Array.from({ length: 9 }, () => uses('Read'))]);
    assert.equal(hook('turn-watch.mjs', main, { hook_event_name: 'PostToolBatch', transcript_path: s.file, agent_id: 'a1', agent_type: 'scout', tool_calls: [] }), null);
    assert.ok(!fs.existsSync(state(main)));
  });
});

describe('a loop whose journal has a line that cannot be read', () => {
  const started = () => {
    const root = repository();
    assert.equal(cli(root, 'loop', 'start', 'fix', '--goal', 'g', '--max-iterations', '2').status, 0);
    return { root, journal: state(root, 'blackboard', 'loops', 'fix.jsonl'), loop: (...args) => cli(root, 'loop', ...args) };
  };
  const damage = (journal, kind) => {
    const all = fs.readFileSync(journal, 'utf8').split('\n');
    const i = all.findLastIndex((l) => l.includes(`"kind":"${kind}"`));
    fs.writeFileSync(journal, all.map((l, n) => (n === i ? l.slice(0, 12) : l)).join('\n'));
  };

  test('grants no iteration, and says which file and which line', () => {
    const { journal, loop } = started();
    assert.equal(loop('next', 'fix').status, 0);
    damage(journal, 'begin');
    const next = loop('next', 'fix');
    assert.equal(next.status, 2);
    assert.match(next.stdout, /could-not-measure[\s\S]*fix\.jsonl[\s\S]*line/);
    assert.equal(loop('status', 'fix').status, 2);
    assert.match(loop('status', 'fix').stdout, /cannot be read/);
  });

  test('a lost end is not read as running, a lost start is not started again', () => {
    const ended = started();
    ended.loop('end', 'fix', '--state', 'gave-up');
    damage(ended.journal, 'end');
    assert.equal(ended.loop('next', 'fix').status, 2);
    assert.equal(ended.loop('status', 'fix').status, 2);
    const lost = started();
    damage(lost.journal, 'start');
    assert.equal(lost.loop('start', 'fix', '--goal', 'g').status, 2);
    assert.equal(lost.loop('next', 'fix').status, 2);
  });

  test('next says that the one before was never reported; status repairs the record a kill left behind', () => {
    const { root, loop } = started();
    loop('next', 'fix');
    assert.match(loop('next', 'fix').stdout, /iteration 2 of 2[\s\S]*iteration 1 was never reported/);
    const record = state(root, 'blackboard', 'loops', 'fix.loop.json');
    fs.writeFileSync(record, '{"status":"running"}');
    loop('status', 'fix');
    assert.equal(JSON.parse(fs.readFileSync(record, 'utf8')).iterations.length, 2);
  });
});

test('the lines helper writes one record per line', () => { assert.equal(lines([says()]).split('\n').length, 2); });
