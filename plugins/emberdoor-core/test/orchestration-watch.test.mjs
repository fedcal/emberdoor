/**
 * M101: what a run is told once per turn (hooks/turn-watch.mjs): its turn limit coming near, a full
 * context, and files an isolated subagent changed outside its worktree. The shipped hook is spawned.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import {
  cleanUp, compacted, contextOf, events, handoff, hook, lines, PLUGIN, PRIVATE, project, prompt, resumed, session, temp, uses,
} from './fixtures/orchestration.mjs';

after(cleanUp);

const turns = (n) => Array.from({ length: n }, () => uses('Read'));
const watch = (root, s, over = {}) => contextOf(hook('turn-watch.mjs', root, {
  hook_event_name: 'PostToolBatch', transcript_path: s.file, agent_id: 'a1', agent_type: 'scout', tool_calls: [], ...over,
}));

describe('the turn limit of a subagent', () => {
  const run = (records, config) => {
    const root = project({ config });
    const s = session();
    const own = s.agent('a1', 'call-1', [prompt(), ...records]);
    return { root, s, more: (...r) => fs.appendFileSync(own, lines(r)), told: (over) => watch(root, s, over) };
  };

  test('nothing before the share; at it, told once to write a partial handoff; the numbers are true', () => {
    const r = run(turns(6));
    assert.equal(r.told(), null);
    r.more(turns(1));
    assert.match(r.told(), /7 of the 10 turns[\s\S]*handoff\.v2[\s\S]*`partial`/);
    assert.equal(r.told(), null, 'the same turn is not told twice');
    r.more(turns(1));
    assert.match(r.told() ?? '', /8 of the 10 turns/, 'told again near the end when nothing was written');
    r.more(turns(1));
    assert.equal(r.told(), null);
    assert.equal(events(r.root, 'checkpoint_asked').length, 2);
  });

  test('not told again near the end when the handoff was written', () => {
    const r = run(turns(7));
    assert.ok(r.told());
    r.more(handoff('partial'));
    assert.equal(r.told(), null);
  });

  test('a resumed subagent counts from its own start', () => {
    const r = run(turns(9));
    assert.ok(r.told());
    r.more(resumed(), turns(2));
    assert.equal(r.told(), null);
    r.more(turns(5));
    assert.match(r.told(), /7 of the 10 turns/);
  });

  test('the share is a setting; no limit declared, no claim about one', () => {
    assert.match(run(turns(5), { orchestration: { checkpointAt: 0.5 } }).told(), /5 of the 10/);
    assert.equal(run(turns(50)).told({ agent_type: 'nobody-knows' }), null);
  });

  test('silent before init, under "off", without a transcript, and it never prints or keeps the session\'s text', () => {
    assert.equal(run(turns(9), { enforcement: 'off' }).told(), null);
    const none = project({ init: false });
    assert.equal(watch(none, session()), null);
    assert.equal(fs.existsSync(path.join(none, '.emberdoor')), false);
    const r = run(turns(9));
    assert.equal(r.told({ transcript_path: '/no/such/file.jsonl' }), null);
    assert.ok(!r.told().includes(PRIVATE));
    const kept = fs.readFileSync(path.join(r.root, '.emberdoor', 'scratch', 'session-1', 'run-a1.json'), 'utf8');
    assert.ok(!kept.includes(PRIVATE));
  });
});

describe('a full context', () => {
  const window = { context_window: { context_window_size: 1000 }, agent_id: undefined, agent_type: undefined };

  test('the main run is told once, and again only after a compaction', () => {
    const root = project();
    const s = session([prompt(), uses('Read', {}, { tokens: 820 })]);
    assert.match(watch(root, s, window), /82% full[\s\S]*the next step is refused/);
    assert.equal(watch(root, s, window), null);
    s.add(compacted(), uses('Read', {}, { tokens: 200 }));
    assert.equal(watch(root, s, window), null);
    s.add(uses('Read', {}, { tokens: 900 }));
    assert.match(watch(root, s, window), /90% full/);
  });

  test('the figure of a subagent is recorded for the office, by steps of five, and falls after a compaction', () => {
    const root = project();
    const s = session();
    const own = s.agent('a1', 'call-1', [prompt()]);
    const window = { context_window: { context_window_size: 1000 } };
    for (const tokens of [410, 430, 440, 470, 720]) {
      fs.appendFileSync(own, lines([uses('Read', {}, { tokens })]));
      watch(root, s, window);
    }
    fs.appendFileSync(own, lines([compacted(), uses('Read', {}, { tokens: 120 })]));
    watch(root, s, window);
    const said = events(root, 'context_pressure');
    assert.deepEqual(said.map((e) => e.percent), [41, 47, 72, 12]);
    for (const e of said) assert.deepEqual([e.agentId, e.agent, typeof e.session], ['a1', 'scout', 'string']);
  });

  test('the figure of the main session is left to the status line, and without a window none is recorded', () => {
    const root = project();
    const s = session([prompt(), uses('Read', {}, { tokens: 500 })]);
    s.agent('a1', 'call-1', [prompt(), uses('Read', {}, { tokens: 500 })]);
    watch(root, s, { agent_id: undefined, agent_type: undefined, context_window: { context_window_size: 1000 } });
    watch(root, s);
    assert.deepEqual(events(root, 'context_pressure'), []);
  });

  test('with no window named by the runtime nothing is claimed', () => {
    const s = session([prompt(), uses('Read', {}, { tokens: 999_999 })]);
    assert.equal(watch(project(), s, { agent_id: undefined }), null);
  });
});

describe('a file written outside the worktree of an isolated subagent', () => {
  const setUp = () => {
    const git = (cwd, ...args) => { const r = spawnSync('git', args, { cwd, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
    const main = path.join(temp('repo'), 'main');
    fs.mkdirSync(path.join(main, '.emberdoor', 'metrics'), { recursive: true });
    fs.writeFileSync(path.join(main, 'file.txt'), 'x');
    git(main, 'init', '-q');
    git(main, 'add', '.');
    git(main, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', 'commit', '-qm', 'x');
    const tree = path.join(main, '.claude', 'worktrees', 'agent-a1');
    git(main, 'worktree', 'add', '-q', tree);
    fs.mkdirSync(path.join(tree, '.emberdoor'), { recursive: true });
    return { main: fs.realpathSync(main), tree: fs.realpathSync(tree) };
  };
  const wrote = (file) => ({ tool_name: 'Write', tool_input: { file_path: file, content: PRIVATE } });

  test('is reported with both paths, by a write tool and by the shell, and is in the report', () => {
    const { main, tree } = setUp();
    const s = session();
    const outside = path.join(main, 'file.txt');
    const told = watch(tree, s, { cwd: tree, tool_calls: [wrote(outside)] });
    assert.ok(told.includes(tree) && told.includes(outside), told);
    assert.ok(!told.includes(PRIVATE));
    const shell = path.join(main, 'shell.txt');
    fs.writeFileSync(shell, 'x');
    assert.ok(watch(tree, s, { cwd: tree, tool_calls: [{ tool_name: 'Bash', tool_input: { command: `echo x > ${shell}` } }] })?.includes(shell));
    const [event] = events(main, 'worktree_escape');
    assert.equal(event.files, 1);
    assert.ok(!JSON.stringify(event).includes(outside), 'the metrics hold no path');
    const r = spawnSync(process.execPath, [path.join(PLUGIN, 'bin', 'emberdoor.mjs'), 'orchestration', 'report'], { cwd: main, encoding: 'utf8', env: { ...process.env, EMBERDOOR_PROJECT_DIR: main } });
    assert.ok(r.stdout.includes(outside) && r.stdout.includes(tree), r.stdout + r.stderr);
  });

  test('the figure of its context is written in the project of the session, not in its worktree', () => {
    const { main, tree } = setUp();
    const s = session();
    s.agent('a1', 'call-1', [prompt(), uses('Read', {}, { tokens: 500 })]);
    watch(tree, s, { cwd: tree, context_window: { context_window_size: 1000 } });
    assert.deepEqual([events(main, 'context_pressure').map((e) => e.percent), events(tree, 'context_pressure')], [[50], []]);
  });

  test('a write inside, one that was refused, and one of an agent without a worktree are not', () => {
    const { main, tree } = setUp();
    const s = session();
    const inside = path.join(tree, 'new.txt');
    fs.writeFileSync(inside, 'x');
    assert.equal(watch(tree, s, { cwd: tree, tool_calls: [wrote(inside)] }), null);
    assert.equal(watch(tree, s, { cwd: tree, tool_calls: [wrote(path.join(main, 'never-made.txt'))] }), null);
    const old = path.join(main, 'file.txt');
    fs.utimesSync(old, new Date(0), new Date(0));
    assert.equal(watch(tree, s, { cwd: tree, tool_calls: [wrote(old)] }), null, 'not changed now');
    fs.writeFileSync(old, 'y');
    assert.equal(watch(main, s, { cwd: main, agent_id: 'b2', tool_calls: [wrote(old)] }), null);
  });

  test('an agent that moved to the main checkout is still the one of its worktree', () => {
    const { main, tree } = setUp();
    const file = path.join(main, 'file.txt');
    assert.ok(watch(main, session(), { cwd: main, tool_calls: [wrote(file)] })?.includes(tree));
  });
});
