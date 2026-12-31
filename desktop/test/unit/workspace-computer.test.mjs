/** What the workspace hears for as long as the app is open (src/parts/workspace/computer.mjs), and to which project it belongs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { commands } from '../../src/parts/workspace/computer.mjs';
import { createProject } from '../engine/claude-project.mjs';

const TASK = 'github:example/orders#70';
const [DEVELOPER, WRITER] = ['emberdoor-dev:spring-engineer', 'emberdoor-research:technical-writer'];
const SINCE = '2026-12-25T10:00:00Z';
const hold = (folder, runId = 'r-1', more = {}) => ({ folder, taskId: TASK, phase: 'analysis', runId, since: SINCE, state: 'running', ...more });
const HOLDS = Object.freeze({ v: 1, kind: 'holds-changed', at: SINCE });

/** The part, over an engine that says what the test says. `/a.wt` is a worktree of the project `/a`. */
function open({ homeOf = async (folder) => folder.replace(/\.wt$/, ''), folder = '/a' } = {}) {
  let listener;
  let seat;
  const state = { folder, held: [], told: 0, ticks: new Set() };
  const made = commands({
    project: { folder: () => state.folder }, tell: (name) => { assert.equal(name, 'workspace'); if (state.fails) throw new Error('the window is gone'); state.told += 1; },
    engine: { holds: () => state.held, subscribe: (hear) => { listener = hear; } },
    runs: { homeOf, seats: (hear) => { seat = hear; } },
    everyMinute: (act) => { state.ticks.add(act); return () => state.ticks.delete(act); },
  });
  const seqs = new Map();
  return {
    state,
    hold(...held) { state.held = held; listener(HOLDS); },
    say(kind, runId = 'r-1', more = {}) {
      seqs.set(runId, (seqs.get(runId) ?? 0) + 1);
      listener({ v: 1, runId, taskId: TASK, seq: seqs.get(runId), at: SINCE, kind, ...more });
    },
    seat: (agent) => seat({ v: 1, kind: 'seat-taken', taskId: TASK, agent, at: SINCE }),
    read: () => made['workspace.read']({ project: state.folder }),
    async agentsIn(path) { state.folder = path; return (await this.read()).desks.map(({ agent }) => agent); },
    refuses: (path) => assert.rejects(made['workspace.read']({ project: path }), /other-project/),
  };
}
const starts = (agent, id = 't-1') => ({ worker: { id, run: 1, agent, parent: null } });

test('the desks answer for the project that is open, and the window is told that something changed and never what', async () => {
  const it = open();
  assert.deepEqual(await it.read(), { desks: [], last: null, programs: [], asks: [] });
  it.hold(hold('/a.wt'));
  it.say('worker-started', 'r-1', starts(DEVELOPER));
  const { desks, programs } = await it.read();
  assert.deepEqual([desks.length, programs.length, it.state.told], [1, 1, 2]);
  await it.refuses('/other');
});

test('a run belongs to the project of its own folder, also when another one was opened before its first news', async () => {
  const it = open();
  it.hold(hold('/a.wt'));
  it.state.folder = '/b';
  it.say('worker-started', 'r-1', starts(DEVELOPER));
  assert.deepEqual([await it.agentsIn('/b'), await it.agentsIn('/a')], [[], [DEVELOPER]]);
  it.state.folder = '/b';
  assert.deepEqual((await it.read()).programs, [], 'and so does its program');
});

test('the same task run from two clones has its desks in each of them, and not those of the other', async () => {
  const it = open();
  it.hold(hold('/a.wt'), hold('/b', 'r-2'));
  it.say('worker-started', 'r-1', starts(DEVELOPER));
  it.say('worker-started', 'r-2', starts(WRITER));
  assert.deepEqual([await it.agentsIn('/a'), await it.agentsIn('/b')], [[DEVELOPER], [WRITER]]);
});

test('each project keeps its own last fact, and the end of a run is told after its folder is free', async () => {
  const it = open();
  it.hold(hold('/a.wt'), hold('/b', 'r-2'));
  it.say('worker-started', 'r-1', starts(DEVELOPER));
  it.say('worker-started', 'r-2', starts(WRITER));
  assert.equal((await it.read()).last.agent, DEVELOPER);
  it.state.held = [];
  it.say('run-ended', 'r-1', { ended: 'finished' });
  assert.equal((await it.read()).last.kind, 'run-ended');
  it.state.folder = '/b';
  assert.equal((await it.read()).last.agent, WRITER);
});

test('news of a run whose folder nobody knows is shown in no project, and a seat belongs to the project that was read', async () => {
  const it = open();
  it.say('worker-started', 'r-9', starts(DEVELOPER));
  assert.deepEqual(await it.agentsIn('/a'), []);
  it.seat(WRITER);
  it.state.folder = '/b';
  assert.deepEqual([await it.agentsIn('/b'), await it.agentsIn('/a')], [[], [WRITER]]);
});

test('a program of an earlier start is there with its project, and in every project when nobody knows where it is', async () => {
  const it = open();
  it.hold(hold('/a.wt', 'left-1', { state: 'may-still-run' }), hold(null, 'left-2', { taskId: null, phase: null, since: null, state: 'may-still-run' }));
  assert.deepEqual((await it.read()).programs.map(({ state, phase }) => [state, phase]), [['may-still-run', 'analysis'], ['may-still-run', null]]);
  it.state.folder = '/b';
  assert.deepEqual((await it.read()).programs.map(({ phase }) => phase), [null]);
});

test('while a program is held the window is told each minute, and not after', async () => {
  const it = open();
  assert.equal(it.state.ticks.size, 0);
  it.hold(hold('/a'));
  it.hold(hold('/a', 'r-1', { state: 'may-still-run' }));
  assert.equal(it.state.ticks.size, 1);
  const before = it.state.told;
  [...it.state.ticks][0]();
  assert.equal(it.state.told, before + 1);
  it.hold();
  assert.equal(it.state.ticks.size, 0);
});

test('when git answers for no folder at all, the desks and the programs are shown all the same, and it is asked again', async () => {
  let asked = 0;
  const it = open({ homeOf: async () => { asked += 1; throw new Error('no git'); } });
  it.hold(hold('/a'));
  it.say('worker-started', 'r-1', starts(DEVELOPER));
  assert.deepEqual(await it.agentsIn('/a'), [DEVELOPER]);
  assert.equal((await it.read()).programs.length, 1);
  assert.ok(asked > 1);
});

/** Git fails for `/a.wt` as long as `state.isDown`, and only for that one. */
function failing() {
  const git = { isDown: true };
  return { git, homeOf: async (folder) => { if (git.isDown && folder === '/a.wt') throw new Error('no git'); return folder.replace(/\.wt$/, ''); } };
}

test('a run whose project nobody can say is shown in every project, with its desks and its program', async () => {
  const { homeOf } = failing();
  const it = open({ homeOf });
  it.hold(hold('/a.wt'));
  it.say('worker-started', 'r-1', starts(DEVELOPER));
  for (const folder of ['/a', '/b']) {
    it.state.folder = folder;
    const { desks, programs } = await it.read();
    assert.deepEqual([desks.map(({ agent, state }) => [agent, state]), programs.map(({ agents }) => agents)], [[[DEVELOPER, 'working']], ['some']], folder);
  }
});

test('when git answers again the news that waited go to the one project, in their order, and to no other', async () => {
  const { git, homeOf } = failing();
  const it = open({ homeOf });
  it.hold(hold('/a.wt'));
  it.say('worker-started', 'r-1', starts(DEVELOPER));
  assert.deepEqual(await it.agentsIn('/b'), [DEVELOPER]);
  git.isDown = false;
  it.say('handoff', 'r-1', { worker: { id: 't-1', run: 1 }, handoff: { file: 'a/1.json', valid: true } });
  it.say('worker-ended', 'r-1', { worker: { id: 't-1', run: 1 }, status: 'completed' });
  assert.deepEqual(await it.agentsIn('/b'), []);
  it.state.folder = '/a';
  const { desks, programs } = await it.read();
  assert.deepEqual([desks.map(({ agent, state, document }) => [agent, state, document]), programs.length], [[[DEVELOPER, 'delivered', 'a/1.json']], 1]);
  git.isDown = true;
  assert.deepEqual([await it.agentsIn('/a'), await it.agentsIn('/b')], [[DEVELOPER], []], 'and what was once known stays');
});

test('a page of a project that git cannot say either does not say that nobody works', async () => {
  const it = open({ homeOf: async (folder) => { if (folder === '/a') throw new Error('no git'); return folder.replace(/\.wt$/, ''); } });
  it.hold(hold('/a.wt'));
  assert.equal((await it.read()).programs.length, 1);
});

test('the change of a team that waits for git is shown only where it was made', async () => {
  const it = open({ homeOf: async () => { throw new Error('no git'); } });
  it.seat(WRITER);
  assert.deepEqual([await it.agentsIn('/a'), await it.agentsIn('/b')], [[WRITER], []]);
});

test('one piece of news that could not be taken stops neither the next nor the page', async () => {
  const it = open();
  it.hold(hold('/a'));
  it.state.fails = true;
  it.say('worker-started', 'r-1', starts(DEVELOPER));
  await assert.doesNotReject(it.read());
  it.state.fails = false;
  it.say('worker-started', 'r-1', starts(WRITER, 't-2'));
  assert.deepEqual(await it.agentsIn('/a'), [DEVELOPER, WRITER]);
});

test('a real worktree and its main checkout are one project', async (t) => {
  const { main, folder, branch } = await createProject(t);
  const it = open({ homeOf: branch.homeOf, folder: main });
  it.hold(hold(folder));
  it.say('worker-started', 'r-1', starts(DEVELOPER));
  assert.deepEqual([await it.agentsIn(main), await it.agentsIn(folder)], [[DEVELOPER], [DEVELOPER]]);
});

test('a worktree that was removed by hand hides no program, and one of a repository whose git folder is elsewhere has its project', async (t) => {
  const { home, main, folder, branch } = await createProject(t);
  await rm(folder, { recursive: true, force: true });
  const gone = open({ homeOf: branch.homeOf, folder: main });
  gone.hold(hold(folder, 'left-1', { state: 'may-still-run' }));
  assert.deepEqual((await gone.read()).programs.map(({ state }) => state), ['may-still-run']);

  const [apart, work] = [path.join(home, 'apart'), path.join(home, 'apart-work')];
  const at = (...args) => execFileSync('git', ['-C', main, ...args], { stdio: 'ignore' });
  at('clone', '-q', '--separate-git-dir', path.join(home, 'elsewhere'), main, apart);
  execFileSync('git', ['-C', apart, 'worktree', 'add', '-q', '-b', 'work', work], { stdio: 'ignore' });
  const it = open({ homeOf: branch.homeOf, folder: apart });
  it.hold(hold(work));
  it.say('worker-started', 'r-1', starts(DEVELOPER));
  assert.deepEqual([await it.agentsIn(apart), (await it.read()).programs.length, await it.agentsIn(main)], [[DEVELOPER], 1, []]);
});
