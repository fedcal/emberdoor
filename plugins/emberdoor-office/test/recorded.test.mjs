/**
 * Three recorded sessions of Claude Code, replayed. What the office shows is compared, moment by moment, with the
 * transcripts Claude Code wrote of the same sessions. The program, its agents, tools, gates and hooks were the real
 * ones; the replies of the model were scripted (test/fixtures/record-sessions.mjs), and nobody was signed in.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { diskReader } from '../lib/disk.mjs';
import { floorOf } from '../lib/floor.mjs';
import { QUIET_AFTER_MS, view } from '../lib/office.mjs';
import { panelsFor } from '../lib/panels.mjs';
import { readProject } from '../lib/project.mjs';
import { readEvents } from '../lib/record.mjs';
import { until } from '../lib/timeline.mjs';
import { dataFolder, PLUGIN } from './helpers.mjs';
import { putIn } from './project-folder.mjs';

const SECOND = 1000;
const NAMES = ['blocked', 'handoffs', 'parallel'];
const ms = (ts) => Date.parse(ts);
const near = (one, other, what) => assert.ok(Math.abs(one - other) <= SECOND, `${what}: ${one}, in truth ${other}`);

async function recorded(t, name) {
  const from = path.join(PLUGIN, 'test', 'fixtures', 'sessions', name);
  const { truth, files } = JSON.parse(fs.readFileSync(path.join(from, 'session.json'), 'utf8'));
  const [data, project] = [dataFolder(t), dataFolder(t)];
  fs.copyFileSync(path.join(from, 'events.jsonl'), path.join(data, 'events.jsonl'));
  for (const file of files) {
    putIn(project, `.emberdoor/${file.path}`, file.text);
    fs.utimesSync(path.join(project, '.emberdoor', file.path), new Date(file.at), new Date(file.at));
  }
  const { events, unread } = readEvents(data);
  assert.equal(unread, 0);
  const read = await readProject(diskReader, project);
  /** The office as it was at `now`: the events until then, and what the project's files said until then. */
  const at = (now) => {
    const session = view(until(events, now), now).sessions[0];
    const known = { ...read, metrics: read.metrics.filter((m) => ms(m.ts) <= now), handoffs: read.handoffs?.filter((h) => h.at <= now) ?? null };
    const panels = panelsFor(session, events, known);
    return { session, panels, desks: new Map(floorOf(session, now, panels).flatMap((r) => r.desks).map((d) => [d.id, d])) };
  };
  return { truth, events, at };
}
/** "1 min 5 s" and "for 5 s, and 1 more call" in milliseconds. */
const spoken = (text) => { const [, h, m, s] = /^(?:for |at least )?(?:(\d+) h ?)?(?:(\d+) min ?)?(?:(\d+) s)?/.exec(text); return ((Number(h ?? 0) * 60 + Number(m ?? 0)) * 60 + Number(s ?? 0)) * SECOND; };
/** The moments to look at: the middle of everything that lasted more than a second, where the delay of a hook does not matter. */
const middles = (marks) => { const all = [...new Set(marks.map(ms))].sort((a, b) => a - b); return all.slice(1).flatMap((to, i) => (to - all[i] > SECOND ? [(to + all[i]) / 2] : [])); };

for (const name of NAMES) {
  test(`${name}: who, on what and for how long, at every moment, as in the transcripts`, async (t) => {
    const { truth, at } = await recorded(t, name);
    const moments = middles(truth.agents.flatMap((a) => [a.began, a.ended, ...a.calls.flatMap((c) => [c.from, c.to])]));
    let compared = 0;
    for (const now of moments) {
      const { session, desks } = at(now);
      const here = truth.agents.filter((a) => ms(a.began) <= now);
      assert.deepEqual(session.agents.filter((a) => a.id !== 'main').map((a) => a.id).sort(), here.map((a) => a.id).sort(), 'who');
      for (const real of here) {
        const seen = session.agents.find((a) => a.id === real.id);
        const desk = desks.get(real.id);
        assert.equal(seen.type, real.type);
        assert.equal(seen.shown === 'ended', ms(real.ended) <= now, `${real.type} ended`);
        near(spoken(desk.time), Math.min(now, ms(real.ended)) - ms(real.began), `${real.type}, time`);
        const open = real.calls.filter((c) => ms(c.from) <= now && ms(c.to) > now);
        assert.equal(seen.open.length > 0, open.length > 0, `${real.type} is in a call`);
        if (open.length === 0) continue;
        assert.equal(desk.tool, open[0].tool);
        // The transcript does not say when a call behind another began, only that it was not before it was asked for.
        if (open[0].behind) { assert.ok(spoken(desk.call) <= now - ms(open[0].from) + SECOND); continue; }
        near(spoken(desk.call), now - ms(open[0].from), `${real.type}, ${open[0].tool}`);
        compared += 1;
      }
    }
    assert.ok(compared >= 3, `${compared} calls were compared`);
    const last = at(Math.max(...truth.agents.map((a) => ms(a.ended))) + SECOND).session;
    for (const real of truth.agents) {
      const seen = last.agents.find((a) => a.id === real.id);
      near(ms(seen.endedAt) - ms(seen.since), ms(real.ended) - ms(real.began), `${real.type}, from beginning to end`);
    }
  });
}

test('blocked: the agent that a gate stopped is shown blocked until its next call, and the other never', async (t) => {
  const { truth, at } = await recorded(t, 'blocked');
  const [stopped, other] = ['emberdoor-dev:spring-engineer', 'emberdoor-quality:test-strategist'].map((type) => truth.agents.find((a) => a.type === type));
  const failed = stopped.calls.findIndex((c) => c.failed);
  const [refused, next] = [stopped.calls[failed], stopped.calls[failed + 1]];
  const poses = (now) => { const { desks } = at(now); return [stopped, other].map(({ id }) => desks.get(id).pose); };
  assert.deepEqual(poses(ms(refused.from) - 100), ['working', 'working']);
  const middle = (ms(refused.to) + ms(next.from)) / 2;
  assert.deepEqual(poses(middle), ['blocked', 'working']);
  const { desks, panels } = at(middle);
  assert.equal(desks.get(stopped.id).gate, 'chmod-777');
  assert.deepEqual(panels.gates.map((g) => [g.agent, g.call]), [[stopped.id, refused.id]]);
  assert.deepEqual(poses(ms(next.from) + SECOND), ['working', 'working']);
});

test('handoffs: every edge goes from the agent that wrote it to the name it wrote, with its state', async (t) => {
  const { truth, at } = await recorded(t, 'handoffs');
  assert.equal(truth.handoffs.length, 3);
  const { panels, desks } = at(Math.max(...truth.agents.map((a) => ms(a.ended))) + SECOND);
  const edges = (list, of) => list.map(of).sort();
  assert.deepEqual(edges(panels.memory.handoffs, (h) => [h.fromId, h.from, String(h.to), h.status].join()), edges(truth.handoffs, (h) => [h.agent, h.from, String(h.to), h.status].join()));
  assert.equal(desks.get(truth.handoffs.find((h) => h.status === 'blocked').agent).pose, 'blocked');
});

const SCHEMA = path.join(PLUGIN, '..', 'emberdoor-core', 'schemas', 'handoff.v2.schema.json');
test('handoffs: each recorded one is a valid handoff.v2, and no gate complained about one while it was recorded', { skip: fs.existsSync(SCHEMA) ? false : 'not measured: the kernel is not beside this plugin' }, async () => {
  const { validate } = await import('../../emberdoor-core/lib/emberdoor.mjs');
  const schema = JSON.parse(fs.readFileSync(SCHEMA, 'utf8'));
  const filesOf = (name) => JSON.parse(fs.readFileSync(path.join(PLUGIN, 'test', 'fixtures', 'sessions', name, 'session.json'), 'utf8')).files;
  const written = NAMES.flatMap(filesOf).filter((f) => f.path.startsWith('blackboard/'));
  assert.equal(written.length, 3);
  for (const { path: file, text } of written) {
    const result = validate(schema, JSON.parse(text));
    assert.deepEqual(Array.isArray(result) ? result : result.errors, [], file);
  }
  assert.doesNotMatch(JSON.stringify(NAMES.flatMap(filesOf)), /contract_violation/);
});

test('parallel: agents of four rooms at once, and the conversation in four calls at once, each with its own time', async (t) => {
  const { truth, at } = await recorded(t, 'parallel');
  const until4 = Math.min(...truth.agents.map((a) => ms(a.ended)));
  const { desks } = at(until4 - SECOND);
  assert.equal(new Set([...desks.values()].filter((d) => !d.main).map((d) => d.room)).size, 4);
  const counted = new Set();
  // When the call that called an agent began, that agent's own transcript says.
  for (const now of middles(truth.main.calls.map((c) => c.to)).concat(until4 - SECOND)) {
    const open = truth.agents.filter((a) => ms(truth.main.calls.find((c) => c.id === a.call).to) > now).sort((a, b) => ms(a.began) - ms(b.began));
    const desk = at(now).desks.get('main');
    assert.equal(desk.tool, 'Agent');
    near(spoken(desk.call), now - ms(open[0].began), `${open.length} calls`);
    assert.equal(Number(/and (\d+) more/.exec(desk.call)?.[1] ?? 0), open.length - 1);
    counted.add(open.length);
  }
  assert.ok(counted.has(4) && counted.size >= 3, `${[...counted]} calls at once`);
});

test('cut short, a recorded session is unknown after a minute, never at work', async (t) => {
  for (const name of NAMES) {
    const { truth, events } = await recorded(t, name);
    const call = truth.agents[0].calls[0];
    const cut = (ms(call.from) + ms(call.to)) / 2;
    const now = cut + QUIET_AFTER_MS + SECOND;
    const { agents } = view(until(events, cut), now).sessions[0];
    assert.equal(agents.find((a) => a.id === truth.agents[0].id).shown, 'unknown');
    assert.ok(agents.every((a) => !['tool', 'active', 'asked'].includes(a.shown)), name);
  }
});

test('what was recorded holds no text, no path and no person', () => {
  for (const name of NAMES) {
    const folder = path.join(PLUGIN, 'test', 'fixtures', 'sessions', name);
    const all = fs.readdirSync(folder).map((f) => fs.readFileSync(path.join(folder, f), 'utf8')).join('');
    assert.doesNotMatch(all, /STEPS|sleep|\/Users\/|\/home\/|\/private\/|sample\.txt/);
  }
});
