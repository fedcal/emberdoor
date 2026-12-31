/** scripts/office-record.mjs, run as a person runs it: 0 clean or shown, 1 something is wrong, 2 could not look. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { FIELDS } from '../lib/office-event.mjs';
import { readEvents } from '../lib/record.mjs';
import { clockOf } from '../lib/text-view.mjs';
import { at, dataFolder, reader, recordOf } from './helpers.mjs';

const MARK = 'MARKER of a private text';
const line = (seconds, event, more = {}) => ({ v: 1, ts: at(seconds), event, session_id: 's-1', project: '00aa11bb22cc33dd', ...more });
const agent = { agent_id: 'a-1', agent_type: 'emberdoor-dev:spring-engineer' };
const SESSION = [line(0, 'SessionStart'), line(1, 'SubagentStart', agent), line(2, 'PreToolUse', { ...agent, tool_name: 'Bash', tool_use_id: 't-1' }), line(3, 'PermissionRequest', { ...agent, tool_name: 'Bash', waiting_for: 'permission' })];
const write = (dir, lines, name = 'events.jsonl') => fs.writeFileSync(path.join(dir, name), lines.map((l) => (typeof l === 'string' ? l : JSON.stringify(l))).join('\n') + '\n');
const run = (dir, ...args) => { const r = reader(...args, '--data', dir); return [r.status, r.stdout + r.stderr]; };

test('check: 0 when every line holds only fields of the list', (t) => {
  const dir = dataFolder(t);
  write(dir, SESSION);
  const [code, out] = run(dir, 'check');
  assert.equal(code, 0, out);
  assert.match(out, /4 lines/);
});

test('check: 1 for a field outside the list, a sentence where a name belongs, or a line that is no event; the text is not repeated', (t) => {
  const wrong = [{ ...line(4, 'Stop'), tool_input: MARK }, { ...line(4, 'Stop'), tool_name: MARK }, `{"${MARK}`, JSON.stringify(line(4, 'Stop')).replace('"event"', `"event":"${MARK}","event"`), { ...line(4, 'Stop'), v: 2 }];
  for (const one of wrong) {
    const dir = dataFolder(t);
    write(dir, [...SESSION, one]);
    const [code, out] = run(dir, 'check');
    assert.equal(code, 1, out);
    assert.match(out, /events\.jsonl:5/);
    assert.doesNotMatch(out, /MARKER/);
  }
});

test('check: a name of a field that is itself a text is not repeated either', (t) => {
  const dir = dataFolder(t);
  write(dir, [{ ...line(0, 'Stop'), [MARK]: 1 }]);
  const [code, out] = run(dir, 'check');
  assert.equal(code, 1);
  assert.doesNotMatch(out, /MARKER/);
});

test('2 when there is nothing to look at, or the question is not understood', (t) => {
  const dir = dataFolder(t);
  for (const command of ['check', 'show']) assert.equal(run(dir, command)[0], 2, command);
  write(dir, ['', '']);
  assert.equal(run(dir, 'check')[0], 2, 'an empty record is not a clean one');
  fs.rmSync(recordOf(dir));
  fs.mkdirSync(recordOf(dir));
  for (const command of ['check', 'show']) assert.equal(run(dir, command)[0], 2, `${command} on a folder`);
  assert.equal(run(dir, 'dance')[0], 2);
  assert.equal(reader('check').status, 2, 'no data folder given');
  assert.equal(reader('check', '--data').status, 2);
  assert.equal(run(dir, 'check', '--al')[0], 2, 'an unknown option');
});

test('show: says who, in which room, on what tool, who waits, and since when', (t) => {
  const dir = dataFolder(t);
  write(dir, SESSION);
  const [code, out] = run(dir, 'show', '--now', at(5));
  assert.equal(code, 0, out);
  assert.match(out, /s-1/);
  assert.match(out, new RegExp(`emberdoor-dev +spring-engineer +asked you at ${clockOf(at(3))} +\\(Bash\\) +4 s`));
  assert.match(out, /No event says that you answered/);
  assert.match(out, /proves nothing/);
});

test('show: silence is unknown, never work, and lines it did not understand are counted', (t) => {
  const dir = dataFolder(t);
  write(dir, [...SESSION.slice(0, 3), 'not json']);
  const [code, out] = run(dir, 'show', '--now', at(600));
  assert.equal(code, 0);
  assert.match(out, /spring-engineer +unknown, was using a tool/);
  assert.match(out, /1 line .*not understood/);
});

test('show --json gives the same state to a program', (t) => {
  const dir = dataFolder(t);
  write(dir, SESSION);
  const r = reader('show', '--json', '--data', dir, '--now', at(5));
  const { sessions, unread } = JSON.parse(r.stdout);
  assert.deepEqual([unread, sessions[0].agents.map((a) => [a.id, a.shown])], [0, [['main', 'idle'], ['a-1', 'asked']]]);
});

test('show: old sessions are left out and counted, and --all brings them back', (t) => {
  const dir = dataFolder(t);
  write(dir, Array.from({ length: 8 }, (_, i) => ({ ...line(i, 'SessionStart'), session_id: `s-${i}` })));
  const [, few] = run(dir, 'show', '--now', at(9));
  assert.ok(few.includes('s-7') && !few.includes('s-0'));
  assert.match(few, /3 older sessions/);
  assert.ok(run(dir, 'show', '--all', '--now', at(9))[1].includes('s-0'));
});

test('export: one session, with fields of the list only, and 2 for a session that is not there', (t) => {
  const dir = dataFolder(t);
  write(dir, [...SESSION, { ...line(4, 'Stop'), tool_input: MARK }, { ...line(4, 'Stop'), session_id: 's-2' }]);
  const r = reader('export', 's-1', '--data', dir);
  assert.equal(r.status, 0, r.stderr);
  const { events } = JSON.parse(r.stdout);
  assert.equal(events.length, 5);
  assert.ok(events.every((e) => e.session_id === 's-1' && Object.keys(e).every((key) => FIELDS.includes(key))));
  assert.doesNotMatch(r.stdout, /MARKER/);
  assert.equal(run(dir, 'export', 's-9')[0], 2);
  assert.equal(run(dir, 'export')[0], 2);
});

test('events are put in the order they happened, over both files', (t) => {
  const dir = dataFolder(t);
  write(dir, [line(0, 'SessionStart')], 'events.1.jsonl');
  write(dir, [line(3, 'PostToolUse', { tool_use_id: 't' }), line(2, 'PreToolUse', { tool_use_id: 't' })]);
  assert.deepEqual(readEvents(dir).events.map((e) => e.event), ['SessionStart', 'PreToolUse', 'PostToolUse']);
});
