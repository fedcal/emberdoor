/** Who is told, when, and how. No test here shows a real notification: the program that would is given by the test. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { attention, isQuiet, readHours, waitingNow } from '../lib/attention.mjs';
import { dataFolderOf, noticeSettings, waitingCount } from '../lib/cli.mjs';
import { notifierOf, tell, watchRecord } from '../lib/notify.mjs';
import { apply, emptyOffice, view } from '../lib/office.mjs';
import { at, dataFolder, START } from './helpers.mjs';
import { putIn } from './project-folder.mjs';

const AFTER = 60_000;
const line = (seconds, event, more = {}) => ({ v: 1, ts: at(seconds), event, session_id: 'session-one', ...more });
const spring = { agent_id: 'a-1', agent_type: 'emberdoor-dev:spring-engineer' };
const ASKS = [line(0, 'SessionStart'), line(1, 'UserPromptSubmit'), line(2, 'SubagentStart', spring), line(9, 'PreToolUse', { ...spring, tool_name: 'Bash', tool_use_id: 't-1' }), line(10, 'PermissionRequest', { ...spring, tool_name: 'Bash', waiting_for: 'permission' })];
const seen = (events, seconds) => view(events.reduce(apply, emptyOffice()), START + seconds * 1000).sessions;
const texts = (events, seconds, options = {}) => attention(seen(events, seconds), START + seconds * 1000, { afterMs: AFTER, ...options }).map((a) => a.text);

test('a question left for longer than the limit is told once, with the agent and no other text', () => {
  assert.deepEqual(texts(ASKS, 70), [], 'at the limit nothing is told yet');
  assert.deepEqual(texts(ASKS, 71), ['spring-engineer (agent a-1) has waited for you for 61 s, in session session-.']);
  const [{ key }] = attention(seen(ASKS, 71), START + 71_000, { afterMs: AFTER });
  assert.deepEqual(texts(ASKS, 90, { told: new Set([key]) }), []);
});

test('other news of the same agent does not start the wait again, and an answer ends it', () => {
  const more = [...ASKS, line(50, 'PostToolUse', { ...spring, tool_name: 'Read', tool_use_id: 't-0' })];
  assert.equal(texts(more, 71).length, 1);
  assert.deepEqual(texts([...ASKS, line(60, 'PostToolUse', { ...spring, tool_name: 'Bash', tool_use_id: 't-1' })], 90), []);
  assert.deepEqual(texts(ASKS, 4000), [], 'a question of an hour ago is a session nobody closed');
});

test('a turn is told when it was long or ended badly, and not when it was over before the telling began', () => {
  const turn = (end, more) => [line(0, 'SessionStart'), line(1, 'UserPromptSubmit'), line(end, more ? 'StopFailure' : 'Stop', more)];
  assert.deepEqual(texts(turn(20), 21), []);
  assert.deepEqual(texts(turn(80), 81), ['Session session- finished after 79 s.']);
  assert.deepEqual(texts(turn(20, { outcome: 'limit' }), 21), ['Session session- stopped (limit).']);
  assert.deepEqual(texts(turn(80), 81, { from: START + 81_000 }), []);
});

test('quiet hours go over midnight, and a badly written pair is no hours at all', () => {
  const night = readHours('22:00-07:00');
  assert.deepEqual([21 * 60 + 59, 22 * 60, 3 * 60, 7 * 60].map((m) => isQuiet(night, m)), [false, true, true, false]);
  assert.deepEqual([12 * 60, 14 * 60].map((m) => isQuiet(readHours('13:00-15:00'), m)), [false, true]);
  assert.deepEqual(['22-7', '25:00-07:00', '08:00-08:00', null].map(readHours), [null, null, null, null]);
});

test('each system has its own way, and the sentence is never part of a command', async () => {
  const text = 'x"; touch owned; "';
  const env = { EMBERDOOR_NOTICE: text };
  for (const [platform, program] of [['darwin', 'osascript'], ['win32', 'powershell.exe'], ['linux', 'notify-send']]) {
    const calls = [];
    const how = await tell(text, { notifier: notifierOf({ platform, has: () => true }), run: async (...call) => { calls.push(call); return true; }, out: assert.fail });
    assert.equal(how, 'system');
    const [[started, args, given]] = calls;
    assert.deepEqual([calls.length, started, given], [1, program, env]);
    assert.deepEqual(args.filter((a) => a !== text && a.includes('touch')), []);
  }
});

test('where there is no notifier, or it fails, the bell of the terminal is used', async () => {
  for (const [platform, has] of [['linux', () => false], ['aix', () => true]]) assert.equal(notifierOf({ platform, has }), null);
  const said = [];
  const out = (l) => said.push(l);
  assert.equal(await tell('one', { notifier: null, out }), 'bell');
  assert.equal(await tell('two', { notifier: notifierOf({ platform: 'darwin', has: () => true }), run: async () => false, out }), 'bell');
  assert.deepEqual(said, ['\u0007Emberdoor: one\n', '\u0007Emberdoor: two\n']);
});

test('following the record, exactly one notification comes out, and none in the quiet hours', async (t) => {
  const data = dataFolder(t);
  fs.writeFileSync(path.join(data, 'events.jsonl'), ASKS.map((l) => `${JSON.stringify(l)}\n`).join(''));
  const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
  let clock = START + 60_000;
  const watched = (hours) => { const said = []; return { said, stop: watchRecord({ data, afterMs: AFTER, hours, everyMs: 10, now: () => clock, say: (text) => said.push(text) }) }; };
  const [open, quiet] = [watched(null), watched({ from: 0, to: 24 * 60 })];
  t.after(() => { open.stop(); quiet.stop(); });
  await wait(60);
  assert.deepEqual(open.said, []);
  clock = START + 71_000;
  await wait(120);
  assert.equal(open.said.length, 1);
  assert.deepEqual(quiet.said, []);
});

test('it is off unless the project asks for it, and a value out of bounds is not used', async (t) => {
  const project = dataFolder(t);
  assert.deepEqual(await noticeSettings(project), { on: false, afterMs: AFTER, hours: null, wrongHours: false });
  putIn(project, '.emberdoor/config.json', { office: { notify: true, notifyAfterSeconds: 90, quietHours: '22:00-07:00' } });
  assert.deepEqual(await noticeSettings(project), { on: true, afterMs: 90_000, hours: { from: 1320, to: 420 }, wrongHours: false });
  putIn(project, '.emberdoor/config.json', { office: { notify: 'yes', notifyAfterSeconds: 0, quietHours: 'at night' } });
  assert.deepEqual(await noticeSettings(project), { on: false, afterMs: AFTER, hours: null, wrongHours: true });
});

test('the number that waits is read from the newest record there is, and is null with none', (t) => {
  const home = dataFolder(t);
  assert.equal(dataFolderOf({}, home), null);
  assert.equal(waitingCount({ data: null }), null);
  putIn(home, '.claude/plugins/data/emberdoor-office-emberdoor/events.jsonl', ASKS.map((l) => `${JSON.stringify(l)}\n`).join(''));
  const data = dataFolderOf({}, home);
  assert.equal(path.basename(data), 'emberdoor-office-emberdoor');
  assert.equal(waitingCount({ data, now: START + 20_000 }), 1);
  assert.equal(waitingNow(seen(ASKS, 5000), START + 5_000_000), 0);
});
