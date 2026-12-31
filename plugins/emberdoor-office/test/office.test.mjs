/** From events to who is in the office. The recorded session is written here, as the recorder would write it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FIELDS, readEvent, readRecord } from '../lib/office-event.mjs';
import { apply, emptyOffice, QUIET_AFTER_MS, view } from '../lib/office.mjs';
import { at, START } from './helpers.mjs';

const line = (seconds, event, more = {}) => ({ ts: at(seconds), event, session_id: 's-1', ...more });
const agent = { agent_id: 'a-1', agent_type: 'emberdoor-dev:spring-engineer' };
const RECORD = [
  line(0, 'SessionStart'), line(5, 'PreToolUse', { tool_name: 'Agent', tool_use_id: 't-1' }), line(6, 'SubagentStart', agent), line(7, 'SubagentStart', agent),
  line(10, 'PreToolUse', { ...agent, tool_name: 'Bash', tool_use_id: 't-2' }), line(20, 'PostToolUse', { ...agent, tool_name: 'Bash', tool_use_id: 't-2', duration_ms: 10_000 }),
  line(30, 'SubagentStop', { agent_id: 'x-9', agent_type: '' }), line(40, 'SubagentStop', agent),
  line(41, 'PostToolUse', { tool_name: 'Agent', tool_use_id: 't-1', duration_ms: 36_000 }), line(50, 'Stop'),
].map((one) => JSON.stringify(one)).join('\n');
const replay = (events) => events.map(readEvent).filter(Boolean).reduce(apply, emptyOffice());
const person = (office, id, seconds) => view(office, START + seconds * 1000).sessions[0].agents.find((a) => a.id === id);

test('a record with only what a hook always gives is read, and nothing is added', () => {
  const { events, unread } = readRecord(RECORD);
  assert.equal(unread, 1, 'the stop of an agent with no type is one of the program itself');
  assert.equal(events.length, 9);
  const office = events.reduce(apply, emptyOffice());
  const one = person(office, 'a-1', 51);
  assert.deepEqual([one.type, one.shown, one.runs, one.parent, one.outcome], ['emberdoor-dev:spring-engineer', 'ended', 1, null, null]);
  assert.equal(Date.parse(one.endedAt) - Date.parse(one.since), 34_000);
  assert.equal(person(office, 'main', 51).shown, 'idle');
});

test('the same record gives the same office, read at once or a line at a time', () => {
  const whole = readRecord(RECORD).events.reduce(apply, emptyOffice());
  const slowly = RECORD.split('\n').flatMap((l) => readRecord(l).events).reduce(apply, emptyOffice());
  assert.deepEqual(slowly, whole);
});

test('no text gets in: a field outside the list, or a sentence where a name belongs, is left out', () => {
  const MARK = 'SECRET of the conversation';
  const texts = { tool_input: MARK, last_assistant_message: MARK, prompt: MARK, description: MARK, cwd: '/home/me', transcript_path: MARK };
  const event = readEvent(line(0, 'PreToolUse', { ...agent, ...texts, tool_name: MARK, agent_type: MARK, project: '/home/me', outcome: MARK, waiting_for: MARK }));
  assert.doesNotMatch(JSON.stringify(event), /SECRET|home/);
  assert.ok(Object.keys(event).every((key) => FIELDS.includes(key)));
  assert.doesNotMatch(JSON.stringify(view(apply(emptyOffice(), event), START)), /SECRET|home/);
});

test('what cannot be understood is counted, never guessed', () => {
  for (const wrong of [null, 7, 'x', [], {}, line(0, 'Dance'), { ...line(0, 'Stop'), ts: 'yesterday' }, { ...line(0, 'Stop'), session_id: 'a b' }, line(0, 'SubagentStart'), { ...line(0, 'Stop'), v: 2 }]) assert.equal(readEvent(wrong), null, JSON.stringify(wrong));
  assert.deepEqual(readRecord('{"ts":"2026-\n\nnot json\n'), { events: [], unread: 2 });
});

test('silence is no news: an agent that says nothing is never shown at work', () => {
  const office = replay([line(0, 'SubagentStart', agent), line(5, 'PreToolUse', { ...agent, tool_name: 'Bash', tool_use_id: 't-2' })]);
  const soon = person(office, 'a-1', 6);
  assert.deepEqual([soon.shown, soon.tool, soon.quiet], ['tool', 'Bash', false]);
  const later = person(office, 'a-1', 6 + QUIET_AFTER_MS / 1000);
  assert.deepEqual([later.shown, later.before, later.quiet, later.heardAt], ['unknown', 'tool', true, at(5)]);
});

test('one that waits for a person goes on waiting, and the time of the last news is there to be shown', () => {
  const office = replay([line(0, 'SubagentStart', agent), line(1, 'PermissionRequest', { ...agent, tool_name: 'Bash', waiting_for: 'permission' })]);
  const later = person(office, 'a-1', 3600);
  assert.deepEqual([later.shown, later.waitingFor, later.quiet, later.heardAt], ['waiting', 'permission', true, at(1)]);
});

test('when the session is lost, whoever had not ended becomes unknown, not finished and not busy', () => {
  const office = replay([line(0, 'SubagentStart', agent), line(1, 'SubagentStart', { agent_id: 'a-2', agent_type: 'Explore' }), line(2, 'SubagentStop', { agent_id: 'a-2', agent_type: 'Explore', outcome: 'completed' }), line(3, 'SessionEnd', { outcome: 'crashed' })]);
  assert.deepEqual(['main', 'a-1', 'a-2'].map((id) => { const a = person(office, id, 3); return [a.shown, a.outcome]; }), [['ended', 'crashed'], ['unknown', null], ['ended', 'completed']]);
});

test('an agent called again is the same one at work again, and one heard of late is not given a beginning', () => {
  const again = replay([line(0, 'SubagentStart', agent), line(1, 'SubagentStop', agent), line(2, 'SubagentStart', agent)]);
  assert.deepEqual([person(again, 'a-1', 2).shown, person(again, 'a-1', 2).runs], ['active', 2]);
  assert.equal(person(replay([line(9, 'SubagentStop', agent)]), 'a-1', 9).since, null);
});

test('who handed over to whom is shown when it was said, and is unknown otherwise', () => {
  const office = replay([line(0, 'SubagentStart', { ...agent, parent_agent_id: 'main' }), line(1, 'SubagentStart', { agent_id: 'a-2', agent_type: 'Explore', parent_agent_id: 'a-1' }), line(2, 'SubagentStart', { agent_id: 'a-3', agent_type: 'Plan' })]);
  assert.deepEqual(['a-1', 'a-2', 'a-3'].map((id) => person(office, id, 2).parent), ['main', 'a-1', null]);
});

test('several calls at once: the agent is free when the last one is over', () => {
  const calls = [line(0, 'PreToolUse', { tool_name: 'Read', tool_use_id: 'r' }), line(0, 'PreToolUse', { tool_name: 'Grep', tool_use_id: 'g' }), line(1, 'PostToolUse', { tool_use_id: 'g' })];
  assert.deepEqual([person(replay(calls), 'main', 1).shown, person(replay(calls), 'main', 1).tool], ['tool', 'Read']);
  assert.equal(person(replay([...calls, line(2, 'PostToolUseFailure', { tool_use_id: 'r' })]), 'main', 2).shown, 'active');
});

test('sessions stay apart, each with its project, and old ones make room', () => {
  const office = replay([{ ...line(0, 'SessionStart'), project: 'p-1' }, { ...line(1, 'SubagentStart', agent), session_id: 's-2', project: 'p-2' }]);
  assert.deepEqual(view(office, START).sessions.map((s) => [s.id, s.project, s.agents.map((a) => a.id)]), [['s-1', 'p-1', ['main']], ['s-2', 'p-2', ['main', 'a-1']]]);
  const many = replay(Array.from({ length: 300 }, (_, i) => ({ ...line(i, 'SessionEnd'), session_id: `s-${i}` })));
  assert.ok(view(many, START).sessions.length <= 100);
});

test('a name that every object has is a name like the others', () => {
  for (const name of ['constructor', '__proto__', 'toString']) {
    const office = replay([{ ...line(0, 'SubagentStart', { agent_id: name, agent_type: name }), session_id: name }]);
    assert.deepEqual(view(office, START).sessions.map((s) => [s.id, s.agents.map((a) => a.id)]), [[name, ['main', name]]]);
  }
});

test('one whose question is withdrawn waits for nobody', () => {
  const asked = [line(0, 'SubagentStart', agent), line(1, 'PreToolUse', { ...agent, tool_name: 'Bash', tool_use_id: 't' }), line(1, 'PermissionRequest', agent)];
  assert.deepEqual([person(replay([...asked, line(2, 'PermissionWithdrawn', agent)]), 'a-1', 2).shown, person(replay([line(0, 'SubagentStart', agent), line(2, 'PermissionWithdrawn', agent)]), 'a-1', 2).waitingFor], ['tool', null]);
});

test('a call that was refused before it ran has no event of its own, and is over when the batch is', () => {
  const refused = [line(0, 'SubagentStart', agent), line(1, 'PreToolUse', { ...agent, tool_name: 'Bash', tool_use_id: 'no' }), line(1, 'PostToolBatch', agent)];
  assert.deepEqual([person(replay(refused), 'a-1', 2).shown, person(replay(refused), 'a-1', 2).tool], ['active', null]);
  const next = replay([...refused, line(3, 'PreToolUse', { ...agent, tool_name: 'Read', tool_use_id: 'yes' })]);
  assert.equal(person(next, 'a-1', 3).tool, 'Read');
  assert.equal(person(replay([line(0, 'SubagentStart', agent), line(1, 'SubagentStop', agent), line(1, 'PostToolBatch', agent)]), 'a-1', 2).shown, 'ended');
});

test('one that waits for a permission goes on waiting while its other calls start and return', () => {
  const asked = [line(0, 'SubagentStart', agent), line(1, 'PreToolUse', { ...agent, tool_name: 'Bash', tool_use_id: 'b' }), line(1, 'PreToolUse', { ...agent, tool_name: 'Read', tool_use_id: 'r' }), line(2, 'PermissionRequest', { ...agent, tool_name: 'Bash', waiting_for: 'permission' })];
  const others = [...asked, line(3, 'PostToolUse', { ...agent, tool_name: 'Read', tool_use_id: 'r' }), line(3, 'PreToolUse', { ...agent, tool_name: 'Grep', tool_use_id: 'g' })];
  assert.deepEqual([person(replay(others), 'a-1', 4).shown, person(replay(others), 'a-1', 4).tool], ['waiting', 'Bash']);
  for (const end of [line(5, 'PostToolUse', { ...agent, tool_name: 'Bash', tool_use_id: 'b' }), line(5, 'PostToolBatch', agent)]) {
    assert.notEqual(person(replay([...others, end]), 'a-1', 5).shown, 'waiting', end.event);
  }
});

test('a name is not a place on disk, and a time is written in one form', () => {
  for (const place of ['/Users/someone/notes', '~/notes', 'C:/work/notes']) {
    const kept = readEvent(line(0, 'PreToolUse', { tool_name: place, agent_type: place }));
    assert.equal(kept.tool_name, undefined, place);
    assert.equal(kept.agent_type, undefined, place);
    assert.equal(readEvent({ ...line(0, 'Stop'), session_id: place }), null, place);
  }
  assert.equal(readEvent(line(0, 'PreToolUse', { agent_type: 'emberdoor-dev:spring-engineer' })).agent_type, 'emberdoor-dev:spring-engineer');
  assert.equal(readEvent({ ...line(0, 'Stop'), ts: '2026-12-25 (after the call with a client)' }), null);
});
