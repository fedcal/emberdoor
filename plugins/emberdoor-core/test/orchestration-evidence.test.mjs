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
const LONG = Array.from({ length: 30 }, (_, i) => `line ${i}\n`).join('');
const at = (minute, record) => ({ ...record, timestamp: `2026-12-31T10:${String(minute).padStart(2, '0')}:00.000Z` });
const timed = (minute, records) => [records].flat(3).map((r) => at(minute, r));
const minute = (m) => ({ GIT_COMMITTER_DATE: `2026-12-31T10:${String(m).padStart(2, '0')}:00Z` });
const gitAt = (root, m, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, ...minute(m) } }).trim();
/** One file written and committed at 10:03, the minute the agent's command ran. Returns the id. */
function change(root, file = 'work.txt', text = 'one\n', m = 3) {
  fs.writeFileSync(path.join(root, file), text);
  git(root, 'add', file);
  gitAt(root, m, 'commit', '-q', '-m', 'work');
  return git(root, 'rev-parse', '--short', 'HEAD');
}
/** What the transcript holds of a command that committed: the line git prints, or nothing with --quiet. */
const ran = (root, output, command = 'git commit -m work') => {
  const [call, result] = uses('Bash', { command });
  return [call, { ...result, cwd: root, message: { content: [{ ...result.message.content[0], content: output }] } }];
};
const start = (root, id = 'a1') => hook('lateral-inject.mjs', root, { hook_event_name: 'SubagentStart', agent_id: id, agent_type: 'scout' });
function commit(root, { quiet = false } = {}) {
  start(root);
  const id = change(root);
  return ran(root, quiet ? '' : `[main ${id}] work\n 1 file changed`);
}
const report = (root) => { const r = orchestrationReport(root, { json: true }); assert.equal(r.code, 0, r.text); return JSON.parse(r.text).waves[0]; };

/** The agent a1 was stopped at its limit at 10:05, was sent a message, and completed at 10:09, before its parent stopped. */
function salvagedRun(root, work, { finishes = true, meta = {} } = {}) {
  const s = session([prompt(), at(5, notice('a1', { turnLimit: { turns: 10 } }))]);
  const own = s.agent('a1', 'call-1', [timed(1, [prompt()]), timed(3, work), ...(finishes ? [at(6, resumed()), at(9, says())] : [])], 'scout', meta);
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

  const counts = (root) => { const r = report(root); return { salvaged: r.salvaged, lost: r.lost, nothing: r.nothingLeft, unknown: r.notChecked, durable: r.durable }; };
  const NOTHING = { salvaged: 0, lost: 0, nothing: 1, unknown: 0, durable: 0 };
  const UNKNOWN = { salvaged: 0, lost: 0, nothing: 0, unknown: 1, durable: 0 };

  test('the words of a command are no commit: nothing to commit, and a search in the log', () => {
    for (const [command, output] of [['git commit -am work || true', 'nothing to commit, working tree clean'], ['git log --grep commit', 'abc']]) {
      const root = repository();
      start(root);
      salvagedRun(root, ran(root, output, command));
      assert.deepEqual(counts(root), NOTHING, command);
    }
  });

  test('a commit that was there when the agent started is not its own, also when git prints it', () => {
    const root = repository();
    const id = change(root);
    start(root);
    salvagedRun(root, ran(root, `[main ${id}] work\n`));
    assert.deepEqual(counts(root), NOTHING);
  });

  test('a quiet commit in a shared folder may be anybody\'s: not known, neither saved nor lost', () => {
    const root = repository();
    salvagedRun(root, commit(root, { quiet: true }));
    assert.deepEqual(counts(root), UNKNOWN);
    assert.match(cli(root, 'report').stdout, /whether its work is there is not known/);
  });

  test('a commit somebody made while the agent ran nothing is not the agent\'s', () => {
    const root = repository();
    start(root);
    change(root, 'other.txt', 'x', 20);
    salvagedRun(root, ran(root, 'ok', 'npm test'));
    assert.deepEqual(counts(root), NOTHING);
  });

  test('with no record of how the repository stood at the start nothing is claimed', () => {
    const root = repository();
    const id = change(root);
    salvagedRun(root, ran(root, `[main ${id}] work\n`));
    assert.deepEqual(counts(root), UNKNOWN);
  });

  test('a quiet commit in the agent\'s own worktree is its own', () => {
    const root = repository();
    const tree = path.join(root, '.claude', 'worktrees', 'agent-a1');
    git(root, 'worktree', 'add', '-q', '-b', 'worktree-agent-a1', tree);
    start(tree);
    change(tree);
    salvagedRun(root, ran(tree, ''), { meta: { worktreePath: tree } });
    assert.deepEqual([counts(root).salvaged, counts(root).durable], [1, 1]);
  });

  test('thrown away it is lost; amended, squashed with other work or rebased it is recognised by its content', () => {
    const after = {
      lost: (root) => git(root, 'reset', '-q', '--hard', 'HEAD~1'),
      amended: (root) => git(root, 'commit', '-q', '--amend', '-m', 'another message'),
      squashed: (root) => { change(root, 'more.txt', 'm\n'); git(root, 'reset', '-q', '--soft', 'HEAD~2'); git(root, 'commit', '-q', '-m', 'all in one'); },
      rebased: (root) => {
        const id = git(root, 'rev-parse', 'HEAD');
        git(root, 'reset', '-q', '--hard', 'HEAD~1');
        change(root, 'long.txt', `top\n${LONG}`);
        git(root, 'cherry-pick', id);
      },
      rewritten: (root) => { fs.writeFileSync(path.join(root, 'long.txt'), `${LONG}something else\n`); git(root, 'commit', '-q', '-a', '--amend', '-m', 'x'); },
    };
    for (const [how, then] of Object.entries(after)) {
      const root = repository();
      change(root, 'long.txt', LONG);
      start(root);
      const id = change(root, 'long.txt', `${LONG}the work\n`);
      salvagedRun(root, ran(root, `[main ${id}] work\n`));
      assert.equal(counts(root).salvaged, 1, how);
      then(root);
      const c = counts(root);
      assert.deepEqual([c.salvaged, c.lost, c.unknown], { lost: [0, 1, 0], rewritten: [0, 0, 1] }[how] ?? [1, 0, 0], how);
    }
  });

  /** The line git prints for a commit. */
  const printed = (...ids) => ids.map((id) => `[main ${id}] work\n`).join('');
  const worktree = (root, id = 'a1') => {
    const tree = path.join(root, '.claude', 'worktrees', `agent-${id}`);
    git(root, 'worktree', 'add', '-q', '-b', `worktree-agent-${id}`, tree);
    return tree;
  };

  test('of two commits one is thrown away: a part, with both numbers, and not counted as saved', () => {
    const away = {
      reset: (root) => git(root, 'reset', '-q', '--hard', 'HEAD~1'),
      rebase: (root) => git(root, 'rebase', '-q', '--onto', 'HEAD~2', 'HEAD~1'),
    };
    for (const [how, then] of Object.entries(away)) {
      const root = repository();
      start(root);
      salvagedRun(root, ran(root, printed(change(root), change(root, 'more.txt'))));
      assert.equal(counts(root).salvaged, 1, how);
      then(root);
      const r = report(root);
      assert.deepEqual([r.salvaged, r.lost, r.partly, r.partlySaved, r.partlyOf], [0, 0, 1, 1, 2], how);
      assert.match(cli(root, 'report').stdout, /salvage {9}0 of 1 \(0%\)[\s\S]*a part of its work: 1 of 2 commits/, how);
    }
  });

  test('a change of mode that was thrown away is not found in a later commit that has the same text', { skip: process.platform === 'win32' }, () => {
    const root = repository();
    change(root, 'run.sh', 'a\n', 0);
    start(root);
    fs.chmodSync(path.join(root, 'run.sh'), 0o755);
    git(root, 'add', 'run.sh');
    gitAt(root, 3, 'commit', '-q', '-m', 'mode');
    salvagedRun(root, ran(root, printed(git(root, 'rev-parse', '--short', 'HEAD'))));
    assert.equal(counts(root).salvaged, 1);
    git(root, 'reset', '-q', '--hard', 'HEAD~1');
    change(root, 'run.sh', 'b\n', 20);
    change(root, 'run.sh', 'a\n', 21);
    assert.equal(counts(root).salvaged, 0);
  });

  test('a commit it only pulled in is not its own', () => {
    const root = repository();
    const tree = worktree(root);
    start(tree);
    change(root, 'other.txt');
    git(tree, 'merge', '-q', '--ff-only', git(root, 'rev-parse', 'HEAD'));
    salvagedRun(root, ran(tree, 'Updating'), { meta: { worktreePath: tree } });
    assert.deepEqual(counts(root), UNKNOWN);
  });

  test('content that was on another branch before it started, or that it picked from somebody else, is not its own', () => {
    for (const thrown of [true, false]) {
      const root = repository();
      const base = git(root, 'branch', '--show-current');
      git(root, 'switch', '-q', '-c', 'old');
      change(root, 'work.txt', 'one\n', 0);
      git(root, 'switch', '-q', base);
      start(root);
      salvagedRun(root, ran(root, printed(change(root, 'work.txt', 'one\n'))));
      if (thrown) git(root, 'reset', '-q', '--hard', 'HEAD~1');
      assert.deepEqual([counts(root).salvaged, counts(root).durable], [0, 0], `thrown away: ${thrown}`);
    }
    const root = repository();
    const tree = worktree(root);
    start(tree);
    change(root, 'other.txt', 'x\n', 20);
    change(root, 'work.txt', 'theirs\n', 20);
    gitAt(tree, 3, 'cherry-pick', git(root, 'rev-parse', 'HEAD'));
    salvagedRun(root, ran(tree, printed(git(tree, 'rev-parse', '--short', 'HEAD'))), { meta: { worktreePath: tree } });
    assert.deepEqual([counts(root).salvaged, counts(root).durable], [0, 0]);
  });

  test('a commit in a nested repository is not known, printed or quiet', () => {
    for (const quiet of [true, false]) {
      const root = repository();
      const inner = path.join(root, 'vendor', 'inner');
      fs.mkdirSync(inner, { recursive: true });
      git(inner, 'init', '-q');
      change(inner, 'z.txt', '0\n', 0);
      start(root);
      const id = change(inner, 'z.txt', '1\n');
      salvagedRun(root, ran(root, quiet ? '' : printed(id)));
      assert.deepEqual(counts(root), UNKNOWN, `quiet: ${quiet}`);
    }
  });

  test('a quiet commit thrown away before the agent stopped is not known, and not "nothing"', () => {
    const root = repository();
    start(root);
    change(root);
    git(root, 'reset', '-q', '--hard', 'HEAD~1');
    salvagedRun(root, ran(root, ''));
    assert.deepEqual(counts(root), UNKNOWN);
  });

  test('beside a commit git named, a quiet one that may be its own too leaves the whole not known', () => {
    const root = repository();
    start(root);
    const id = change(root);
    change(root, 'quiet.txt');
    salvagedRun(root, ran(root, printed(id)));
    assert.deepEqual([counts(root).salvaged, counts(root).unknown], [0, 1]);
  });

  test('what the agent itself amended before it ended is one piece of work, not two', () => {
    const root = repository();
    start(root);
    const first = change(root);
    fs.writeFileSync(path.join(root, 'work.txt'), 'better\n');
    gitAt(root, 3, 'commit', '-q', '-a', '--amend', '-m', 'work');
    salvagedRun(root, ran(root, printed(first, git(root, 'rev-parse', '--short', 'HEAD'))));
    assert.equal(counts(root).salvaged, 1);
  });

  test('in its own worktree: rebased by itself it is there, squashed into main it is there, removed with its branch it is lost', () => {
    const run = (between, after) => {
      const root = repository();
      const tree = worktree(root);
      start(tree);
      change(tree);
      between?.(root, tree);
      salvagedRun(root, ran(tree, ''), { meta: { worktreePath: tree } });
      after?.(root, tree);
      return counts(root);
    };
    const remove = (root, tree) => { git(root, 'worktree', 'remove', '--force', tree); git(root, 'branch', '-D', 'worktree-agent-a1'); };
    assert.equal(run((root, tree) => { change(root, 'other.txt', 'x\n', 20); gitAt(tree, 3, 'rebase', '-q', git(root, 'rev-parse', 'HEAD')); }).salvaged, 1);
    assert.equal(run(null, (root, tree) => { git(root, 'merge', '-q', '--squash', 'worktree-agent-a1'); git(root, 'commit', '-q', '-m', 'all'); remove(root, tree); }).salvaged, 1);
    assert.equal(run(null, remove).lost, 1);
    assert.deepEqual(run(remove), UNKNOWN, 'removed before the stop was recorded: its log is gone with it');
  });

  test('what another agent commits in its own worktree at the same moment does not make this one unknown', () => {
    const root = repository();
    const [tree, other] = [worktree(root), worktree(root, 'b2')];
    start(tree);
    change(tree);
    change(other, 'theirs.txt');
    salvagedRun(root, ran(tree, ''), { meta: { worktreePath: tree } });
    assert.equal(counts(root).salvaged, 1);
  });

  test('a case that is not known is said and left out of both percentages', () => {
    const root = repository();
    salvagedRun(root, commit(root, { quiet: true }));
    const { stdout } = cli(root, 'report');
    assert.match(stdout, /durable output {2}0 of 0; 1 not known and left out/);
    assert.match(stdout, /salvage {9}0 of 0; 1 not known and left out/);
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
    assert.match(cli(none, 'report').stdout, /finished after the stop and left nothing of its own on disk/);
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
