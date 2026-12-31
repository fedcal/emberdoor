/**
 * Three sessions acted out in real time, each event written by the recorder as Claude Code starts it, a process
 * with its input on stdin. Whoever acts them keeps the truth with a clock of its own; the office must say the same.
 * They are not sessions of Claude Code: the inputs follow its hooks reference.
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { diskReader } from '../lib/disk.mjs';
import { floorOf } from '../lib/floor.mjs';
import { apply, emptyOffice, QUIET_AFTER_MS, view } from '../lib/office.mjs';
import { panelsFor } from '../lib/panels.mjs';
import { readProject } from '../lib/project.mjs';
import { readEvents } from '../lib/record.mjs';
import { dataFolder, hookAsync, payload } from './helpers.mjs';
import { putIn } from './project-folder.mjs';

const SECOND = 1000;
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const agent = (id, type) => ({ agent_id: id, agent_type: type });

/** An actor: tells the recorder what happens and writes down when, by its own clock. */
function actor(data) {
  const truth = {};
  const tell = (event, more) => hookAsync(data, payload(event, more));
  return {
    truth, tell,
    async work(who, tool, ms, { ends = true } = {}) {
      const mine = { type: who.agent_type, began: Date.now(), tool, ended: null };
      truth[who.agent_id] = mine;
      await tell('SubagentStart', who);
      const call = { ...who, tool_name: tool, tool_use_id: `t-${who.agent_id}` };
      await tell('PreToolUse', call);
      await wait(ms);
      if (!ends) return;
      await tell('PostToolUse', { ...call, duration_ms: ms });
      mine.took = ms;
      mine.ended = Date.now();
      await tell('SubagentStop', who);
    },
  };
}
const officeOf = (data, now = Date.now()) => view(readEvents(data).events.reduce(apply, emptyOffice()), now).sessions[0];

/** Who, what and how long, to the second, for every agent. */
function checkAgainst(truth, session) {
  const people = session.agents.filter((a) => a.id !== 'main');
  assert.deepEqual(people.map((a) => a.id).sort(), Object.keys(truth).sort(), 'who');
  for (const seen of people) {
    const real = truth[seen.id];
    assert.equal(seen.type, real.type);
    assert.ok(Math.abs(Date.parse(seen.since) - real.began) <= SECOND, `${seen.id} began`);
    if (real.ended === null) {
      assert.deepEqual([seen.endedAt, seen.tool], [null, real.tool]);
      continue;
    }
    const lasted = Date.parse(seen.endedAt) - Date.parse(seen.since);
    assert.ok(Math.abs(lasted - (real.ended - real.began)) <= SECOND, `${seen.id} lasted ${lasted} ms, in truth ${real.ended - real.began}`);
    assert.deepEqual([seen.tookMs, seen.shown], [real.took, 'ended']);
  }
}
const poses = (session, panels, now = Date.now()) => Object.fromEntries(floorOf(session, now, panels).flatMap((r) => r.desks).map((d) => [d.id, d.pose]));

test('one agent is blocked: its call fails, another waits for a person, a third goes on', async (t) => {
  const data = dataFolder(t);
  const { truth, tell, work } = actor(data);
  await tell('SessionStart', { source: 'startup' });
  const [failed, waits, goesOn] = [agent('a-1', 'emberdoor-dev:spring-engineer'), agent('a-2', 'emberdoor-quality:test-strategist'), agent('a-3', 'Explore')];
  await Promise.all([failed, waits, goesOn].map((who) => work(who, 'Bash', 600, { ends: false })));
  await tell('PostToolUseFailure', { ...failed, tool_name: 'Bash', tool_use_id: 't-a-1', error: 'x' });
  await tell('PermissionRequest', { ...waits, tool_name: 'Bash' });
  const session = officeOf(data);
  assert.deepEqual(poses(session, null), { main: 'idle', 'a-1': 'blocked', 'a-2': 'waiting', 'a-3': 'working' });
  checkAgainst({ ...truth, 'a-1': { ...truth['a-1'], tool: null } }, session);
});

test('a chain of handoffs: each edge goes from the right agent to the right name', async (t) => {
  const data = dataFolder(t);
  const project = dataFolder(t);
  putIn(project, '.emberdoor/config.json', {});
  const { truth, tell, work } = actor(data);
  await tell('SessionStart', { source: 'startup' });
  const chain = [['a-1', 'domain-modeler', ['spring-engineer'], 'complete'], ['a-2', 'spring-engineer', ['test-strategist'], 'awaiting-reply'], ['a-3', 'test-strategist', ['spring-engineer'], 'blocked']];
  for (const [id, name, to, status] of chain) {
    await work(agent(id, `emberdoor-dev:${name}`), 'Write', 300, { ends: id !== 'a-3' });
    putIn(project, path.join('.emberdoor', 'blackboard', 'w1', `${name}.json`), { schema: 'handoff.v2', producedBy: name, to, status, wave: 'w1', artifacts: [] });
  }
  const session = officeOf(data);
  checkAgainst(truth, session);
  const panels = panelsFor(session, readEvents(data).events, await readProject(diskReader, project));
  assert.deepEqual(panels.memory.handoffs.map((h) => [h.fromId, h.from, h.to, h.status]), chain);
  assert.equal(poses(session, panels)['a-3'], 'blocked', 'its handoff says so');
});

test('agents of four rooms at the same time: each with its own beginning, end and duration', async (t) => {
  const data = dataFolder(t);
  const { truth, tell, work } = actor(data);
  await tell('SessionStart', { source: 'startup' });
  const people = ['emberdoor-dev:spring-engineer', 'emberdoor-dev:spring-engineer', 'emberdoor-quality:test-strategist', 'emberdoor-legal:privacy-engineer', 'Explore'];
  await Promise.all(people.map(async (type, i) => { await wait(i * 150); await work(agent(`a-${i}`, type), 'Bash', 300 + i * 400); }));
  const session = officeOf(data);
  checkAgainst(truth, session);
  const rooms = Object.fromEntries(floorOf(session, Date.now(), null).map((r) => [r.name, r.desks.length]));
  assert.deepEqual(rooms, { session: 1, lobby: 1, 'emberdoor-dev': 2, 'emberdoor-legal': 1, 'emberdoor-quality': 1 });
});

test('a gap in the record is unknown, never at work', async (t) => {
  const data = dataFolder(t);
  const { tell, work } = actor(data);
  await tell('SessionStart', { source: 'startup' });
  await work(agent('a-1', 'Explore'), 'Bash', 100, { ends: false });
  const later = Date.now() + QUIET_AFTER_MS + SECOND;
  assert.equal(officeOf(data, later).agents.find((a) => a.id === 'a-1').shown, 'unknown');
  assert.deepEqual(poses(officeOf(data, later), null, later), { main: 'idle', 'a-1': 'unknown' });
});
