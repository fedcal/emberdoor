/** The panels, each from a project folder as Emberdoor leaves it. What was not measured is said, never shown as 0. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { diskReader } from '../lib/disk.mjs';
import { FIELDS } from '../lib/office-event.mjs';
import { apply, emptyOffice, view } from '../lib/office.mjs';
import { DOCUMENTED, levelOf, pageOf, panelsFor } from '../lib/panels.mjs';
import { floorOf, labelOf } from '../lib/floor.mjs';
import { STATE_DIRS } from '../lib/names.mjs';
import { gateLines, memoryLines, tokenLines } from '../lib/panel-text.mjs';
import { readProject } from '../lib/project.mjs';
import { emptyTimeline, feed, until } from '../lib/timeline.mjs';
import { dataFolder, PLUGIN, reader } from './helpers.mjs';
import { METRICS, before, projectFolder, putIn } from './project-folder.mjs';
import { EVENTS, NOW, SESSION } from './told-session.mjs';

const line = (seconds, event, more = {}) => ({ v: 1, ts: before(seconds), event, session_id: 's-1', ...more });
const spring = { agent_id: 'a-0', agent_type: 'emberdoor-dev:spring-engineer' };
const LIVE = [line(30, 'SessionStart'), line(20, 'SubagentStart', spring), line(5, 'PreToolUse', { ...spring, tool_name: 'Bash', tool_use_id: 't-0' })];
const NAMES = new Map([['main', 'main conversation'], ['a-0', 'spring-engineer'], ['a-7', 'the second one']]);
async function panels(project, events = LIVE) {
  const session = view(events.reduce(apply, emptyOffice()), Date.now()).sessions[0];
  return panelsFor(session, events, project === null ? null : await readProject(diskReader, project));
}

test('gates: which one stopped whom, on the right desk, with its page and none of its text', async (t) => {
  const metrics = [...METRICS(), { ts: before(1), kind: 'gate_blocked', gate: 'read-before-write', session: 's-1', agentType: spring.agent_type, toolUseId: 'not-in-the-record', file: 'MARKER' },
    { ts: before(1), kind: 'gate_blocked', gate: 'secrets', session: 'another', agentType: 'main', toolUseId: 'x' }];
  const found = await panels(projectFolder(t, { metrics }));
  assert.deepEqual(found.gates.map((g) => [g.gate, g.agent]), [['rm-recursive-force', 'a-0'], ['verify-before-claiming', 'main'], ['read-before-write', 'a-0']]);
  assert.match(gateLines(found, NAMES)[0], /rm-recursive-force stopped spring-engineer$/);
  assert.doesNotMatch(JSON.stringify(found), /MARKER/);
});

test('gates: with two agents of one kind and no call to tell them apart, no desk is chosen', async (t) => {
  const twin = { agent_id: 'a-7', agent_type: spring.agent_type };
  const metrics = [{ ts: before(1), kind: 'gate_blocked', gate: 'read-before-write', session: 's-1', agentType: spring.agent_type, toolUseId: 'none' }];
  const found = await panels(projectFolder(t, { metrics }), [...LIVE, line(4, 'SubagentStart', twin)]);
  assert.equal(found.gates[0].agent, null);
  assert.match(gateLines(found, NAMES)[0], /an agent of the kind emberdoor-dev:spring-engineer$/);
});

test('every gate with a page of its own leads there, and the list is the folder of those pages', (t) => {
  const folder = path.resolve(PLUGIN, '..', '..', 'site', 'src', 'content', 'docs', 'en', 'reference', 'gates');
  if (!fs.existsSync(folder)) { t.skip('not measured: the plugin is not in its repository'); return; }
  const pages = fs.readdirSync(folder).filter((f) => f !== 'index.md').map((f) => f.replace(/\.mdx?$/, '')).sort();
  assert.deepEqual([...DOCUMENTED].sort(), pages);
  assert.match(pageOf('secret:aws'), /\/secrets\/$/);
  assert.match(pageOf('one-nobody-wrote-about'), /\/reference\/gates\/$/);
});

test('tokens: measured for each agent, and UNPRICED without the user\'s own prices', async (t) => {
  const said = tokenLines(await panels(projectFolder(t)));
  assert.match(said[0], /^Session: 1,200 in, 340 out, 56,000 from cache \(measured\); claude-opus-5-6; cost UNPRICED$/);
  assert.ok(said.some((l) => /^spring-engineer: 1,000 in.*\(measured\).*UNPRICED$/.test(l)));
  assert.ok(said.some((l) => /^appsec-reviewer: 200 in/.test(l)));
  assert.match(said.at(-1), /^Context: not measured/);
});

test('tokens: what an agent gave back is an estimate, and is called one', async (t) => {
  const metrics = [{ ts: before(2), kind: 'subagent_return', session: 's-1', agent: 'emberdoor-dev:spring-engineer', tokens: 410 }];
  const said = tokenLines(await panels(projectFolder(t, { metrics })));
  assert.ok(said.some((l) => /gave back about 410 tokens \(estimated\)$/.test(l)), said.join('\n'));
});

test('tokens: with prices the cost is theirs, with their date; a model without a price makes the sum UNPRICED', async (t) => {
  const project = projectFolder(t);
  const price = { inputPerMTok: 10, outputPerMTok: 100, cacheWritePerMTok: 1, cacheReadPerMTok: 1 };
  const write = (models) => putIn(project, '.emberdoor/economics/pricing.json', { currency: 'EUR', asOf: '2026-12-01', models });
  write({ 'claude-opus-5-6': price });
  // 1200 in at 10, 340 out at 100 and 56000 cached at 1, for a million each: 0.102
  assert.match(tokenLines(await panels(project))[0], /cost 0\.10 EUR, prices of 2026-12-01$/);
  write({ 'another-model': price });
  assert.match(tokenLines(await panels(project))[0], /cost UNPRICED$/);
  write({ 'claude-opus-5-6': Object.fromEntries(Object.keys(price).map((k) => [k, 0])) });
  assert.match(tokenLines(await panels(project))[0], /cost UNPRICED$/, 'zeros are blanks nobody filled in');
});

test('tokens and gates: with no record of them the panel says not measured, and never 0', async (t) => {
  for (const project of [projectFolder(t, { metrics: null }), dataFolder(t), null]) {
    const found = await panels(project);
    assert.match(tokenLines(found)[0], /^Tokens: not measured/);
    assert.match(gateLines(found, NAMES)[0], /^Gates: not measured/);
  }
  const quiet = await panels(projectFolder(t, { metrics: [{ ts: before(1), kind: 'gate_blocked', gate: 'secrets', session: 'another' }] }));
  assert.deepEqual(gateLines(quiet, NAMES), ['No gate stopped or asked anything in this session.']);
});

test('context: the level is the share of the window that the status line measured', async (t) => {
  const metrics = [30, 91].map((percent, i) => ({ ts: before(9 - i), kind: 'context_pressure', session: 's-1', percent }));
  const found = await panels(projectFolder(t, { metrics }));
  assert.equal(tokenLines(found).at(-1), 'Context: 91% full, high (measured)');
  assert.deepEqual([0, 59, 60, 85].map(levelOf), ['low', 'low', 'rising', 'high']);
});

test('context: each agent by its own last figure, two of one kind told apart, and the session is not one of them', async (t) => {
  const full = (seconds, percent, more = {}) => ({ ts: before(seconds), kind: 'context_pressure', session: 's-1', percent, ...more });
  const metrics = [full(9, 40), full(8, 30, { agentId: 'a-0', agent: spring.agent_type }), full(7, 86, { agentId: 'a-0', agent: spring.agent_type }),
    full(6, 61, { agentId: 'a-7', agent: spring.agent_type }), full(5, 99, { agentId: 'a-9', agent: 'other', session: 'another' }), full(4, 12, { agentId: '/MARKER one', agent: 'x' })];
  const found = await panels(projectFolder(t, { metrics }));
  assert.deepEqual(tokenLines(found, NAMES).filter((l) => /% full/.test(l)), ['Context: 40% full, low (measured)', 'Context of spring-engineer: 86% full, high (estimated)', 'Context of the second one: 61% full, rising (estimated)']);
  assert.deepEqual(found.tokens.contexts.map((c) => c.id), ['a-0', 'a-7']);
  assert.match(tokenLines(await panels(projectFolder(t, { metrics: metrics.slice(1) })), NAMES).join('\n'), /Context: not measured/, 'the figure of an agent is not the one of the session');
});

test('memory: the ids of the facts given to the session, each once; no record of any is not measured', async (t) => {
  const given = (ids, session = 's-1') => ({ ts: before(3), kind: 'memory_recall', by: 'prompt', session, ids });
  const facts = async (metrics) => memoryLines(await panels(projectFolder(t, { metrics })))[2];
  assert.equal(await facts([given(['fact-0002', 'fact-0001']), given(['fact-0001', 'MARKER with words', { a: 1 }]), given(['fact-0009'], 'another')]), 'Facts given to this session: fact-0002, fact-0001');
  assert.equal(await facts([given(['fact-0009'], 'another')]), 'Facts given to this session: none');
  assert.equal(await facts([]), 'Facts given to this session: not measured');
});

test('tokens: a budget that the end of the session found passed is said with its basis', async (t) => {
  const metrics = [{ ts: before(1), kind: 'session_end', session: 's-1', budgetWarnings: [{ budget: 'w1', scope: 'wave', used: 1200, limit: 1000, basis: 'estimated', note: 'MARKER' }] }];
  const said = tokenLines(await panels(projectFolder(t, { metrics })));
  assert.ok(said.includes('The token budget of the wave w1 was passed: 1,200 of 1,000 tokens (estimated), said at the end of this session'), said.join('\n'));
});

test('memory: four lessons, a signal and the handoff that waits, with whom it is for', async (t) => {
  const said = memoryLines(await panels(projectFolder(t)));
  assert.deepEqual(said, ['Lessons to look at: 4', 'Signals without an answer: 1', 'Facts given to this session: not measured', 'Handoff spring-engineer to test-strategist: awaiting-reply']);
  assert.deepEqual(memoryLines(await panels(null)).slice(0, 2), ['Lessons to look at: not measured', 'Signals without an answer: not measured']);
});

test('the folder of a project under its former name is read too', async (t) => {
  assert.equal((await panels(projectFolder(t, { state: STATE_DIRS[0] }))).gates.length, 2);
});

test('replay: at the end it is the live office, at each moment it is what was known then', () => {
  const live = feed(emptyTimeline(), EVENTS).office;
  assert.deepEqual(until(EVENTS, NOW), live);
  for (const at of EVENTS.map((e) => Date.parse(e.ts))) {
    assert.deepEqual(until(EVENTS, at), EVENTS.filter((e) => Date.parse(e.ts) <= at).reduce(apply, emptyOffice()));
  }
  // A line that arrives late, after younger ones, ends in the same office.
  const late = EVENTS.filter((_, i) => i !== 3);
  assert.deepEqual(feed(feed(emptyTimeline(), late), [EVENTS[3]]).office, live);
});

test('export: the snapshot of a session holds fields of the list and nothing else', (t) => {
  const data = dataFolder(t);
  fs.writeFileSync(path.join(data, 'events.jsonl'), EVENTS.map((e) => `${JSON.stringify({ ...e, prompt: 'MARKER' })}\n`).join(''));
  const { status, stdout } = reader('export', SESSION, '--data', data);
  assert.equal(status, 0);
  assert.doesNotMatch(stdout, /MARKER/);
  const { events } = JSON.parse(stdout);
  assert.equal(events.length, EVENTS.length);
  assert.deepEqual(events.flatMap((e) => Object.keys(e)).filter((k) => !FIELDS.includes(k)), []);
});

test('under a desk, what tells two agents apart is never cut', () => {
  const twins = ['a-1', 'a-15'].map((agent_id) => line(9, 'SubagentStart', { agent_id, agent_type: spring.agent_type }));
  const desks = floorOf(view(twins.reduce(apply, emptyOffice()), Date.now()).sessions[0], Date.now()).flatMap((r) => r.desks);
  const labels = desks.filter((d) => !d.main).map((d) => labelOf(d, 12));
  assert.deepEqual(labels.map(([, mark]) => mark), ['a-1', 'a-15']);
  assert.deepEqual([labelOf({ kind: 'spring-engineer', mark: null }, 12), labelOf({ kind: 'Explore', mark: null }, 12)], [['spring-', 'engineer'], ['Explore', '']]);
  for (const kind of ['spring-engineer', 'averyveryverylongname', 'one-two-three-four-five-six']) for (const words of labelOf({ kind, mark: null }, 12)) assert.ok(words.length <= 12, words);
});

const deskWith = (events, gates, now) => floorOf(view(events.reduce(apply, emptyOffice()), now).sessions[0], now, { gates, memory: { handoffs: null } }).flatMap((r) => r.desks).find((d) => d.id === 'a-0');
const stopped = (seconds, call) => ({ ts: before(seconds), kind: 'gate_blocked', gate: 'rm-recursive-force', agent: 'a-0', call });

test('a call that a gate stopped is not going on: no time is counted for it', () => {
  const now = Date.now();
  const one = deskWith(LIVE, [stopped(4.9, 't-0')], now);
  assert.deepEqual([one.pose, one.says, one.tool, one.call], ['blocked', 'stopped by a gate', 'Bash', 'stopped']);
  const other = { ...spring, tool_name: 'Read', tool_use_id: 't-9' };
  const goesOn = deskWith([...LIVE, line(3, 'PreToolUse', other)], [stopped(4.9, 't-0')], now);
  assert.deepEqual([goesOn.pose, goesOn.tool], ['working', 'Read']);
  assert.match(goesOn.call, /^for 3 s$/);
  const free = deskWith([...LIVE, line(3, 'PreToolUse', other), line(1, 'PostToolUse', { ...other, duration_ms: 2000 })], [stopped(4.9, 't-0')], now);
  assert.deepEqual([free.pose, free.says, free.tool], ['working', 'at work', null]);
});

test('a gate that asked a person: whether the call goes on is not known, so no time is said', () => {
  const desk = deskWith(LIVE, [{ ...stopped(4.9, 't-0'), kind: 'gate_escalated' }], Date.now());
  assert.deepEqual([desk.pose, desk.tool, desk.call], ['blocked', 'Bash', '']);
});

test('the gate on a panel names the call it stopped, so that the desk can leave it out', async (t) => {
  assert.equal((await panels(projectFolder(t))).gates[0].call, 't-0');
});
