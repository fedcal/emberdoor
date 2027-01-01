/** Who is told, when, and how. No test here shows a real notification: the program that would is given by the test. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { askedNow, attention, budgetNotices, isQuiet, readHours } from '../lib/attention.mjs';
import { cost } from '../../emberdoor-core/test/growth.mjs';
import { askedCount, dataFolderOf, noticeSettings } from '../lib/cli.mjs';
import { notifierOf, tell, watchRecord } from '../lib/notify.mjs';
import { apply, emptyOffice, view } from '../lib/office.mjs';
import { readMetric } from '../lib/project.mjs';
import { readEvents } from '../lib/record.mjs';
import { clockOf } from '../lib/text-view.mjs';
import { at, dataFolder, START } from './helpers.mjs';
import { putIn } from './project-folder.mjs';

const AFTER = 60_000;
const line = (seconds, event, more = {}) => ({ v: 1, ts: at(seconds), event, session_id: 'session-one', ...more });
const spring = { agent_id: 'a-1', agent_type: 'emberdoor-dev:spring-engineer' };
const ASKS = [line(0, 'SessionStart'), line(1, 'UserPromptSubmit'), line(2, 'SubagentStart', spring), line(9, 'PreToolUse', { ...spring, tool_name: 'Bash', tool_use_id: 't-1' }), line(10, 'PermissionRequest', { ...spring, tool_name: 'Bash', waiting_for: 'permission' })];
const seen = (events, seconds) => view(events.reduce(apply, emptyOffice()), START + seconds * 1000).sessions;
const texts = (events, seconds, options = {}) => attention(seen(events, seconds), START + seconds * 1000, { afterMs: AFTER, ...options }).map((a) => a.text);

test('a question with nothing after it for longer than the limit is told once, with the agent and no other text', () => {
  assert.deepEqual(texts(ASKS, 70), [], 'at the limit nothing is told yet');
  assert.deepEqual(texts(ASKS, 71), [`spring-engineer (agent a-1) asked you at ${clockOf(at(10))}, in session session-. No news of it since.`]);
  const [{ key }] = attention(seen(ASKS, 71), START + 71_000, { afterMs: AFTER });
  assert.deepEqual(texts(ASKS, 90, { told: new Set([key]) }), []);
});

test('any news of the agent after its question ends the telling: a person who said yes is not called', () => {
  for (const more of [{ tool_name: 'Read', tool_use_id: 't-0' }, { tool_name: 'Bash', tool_use_id: 't-1' }]) assert.deepEqual(texts([...ASKS, line(50, 'PostToolUse', { ...spring, ...more })], 90), []);
  assert.deepEqual(texts(ASKS, 4000), [], 'a question of an hour ago is a session nobody closed');
});

test('no notice or state says that somebody waits: that the person answered is not known', () => {
  // Yes at 13 s, which nothing reports; the command runs for more than a minute.
  const [notice] = texts(ASKS, 75);
  assert.doesNotMatch(notice, /wait/);
  assert.equal(seen(ASKS, 75)[0].agents.find((a) => a.id === 'a-1').shown, 'unknown');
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

test('the number that asked is read from the newest record there is, and is null with none', (t) => {
  const home = dataFolder(t);
  assert.equal(dataFolderOf({}, home), null);
  assert.equal(askedCount({ data: null }), null);
  putIn(home, '.claude/plugins/data/emberdoor-office-emberdoor/events.jsonl', ASKS.map((l) => `${JSON.stringify(l)}\n`).join(''));
  const data = dataFolderOf({}, home);
  assert.equal(path.basename(data), 'emberdoor-office-emberdoor');
  assert.equal(askedCount({ data, now: START + 20_000 }), 1);
  assert.equal(askedNow(seen(ASKS, 5000), START + 5_000_000), 0);
});

const ENDED = (seconds, more = {}) => ({ ts: at(seconds), kind: 'session_end', session: 'session-one', reason: 'other', budgetWarnings: [{ budget: 'w1', scope: 'wave', used: 1200, limit: 1000, basis: 'measured', ...more }] });
const budgets = (raw, options) => budgetNotices([raw].map(readMetric).filter(Boolean), options).map((n) => n.text);

test('a budget that was passed is told with its numbers, their basis and no text of the project', () => {
  assert.deepEqual(budgets(ENDED(5)), ['The token budget of the wave w1 was passed: 1,200 of 1,000 tokens (measured), said at the end of session session-.']);
  assert.deepEqual(budgets(ENDED(5), { from: START + 6000 }), [], 'said before the telling began');
  assert.match(budgets(ENDED(5, { budget: 'MARKER of a text\u001b[31m' }))[0], /^The token budget of a wave was passed/);
  for (const wrong of [{ used: '1200' }, { basis: 'guessed' }, { scope: 'MARKER' }, { limit: -1 }]) assert.deepEqual(budgets(ENDED(5, wrong)), [], JSON.stringify(wrong));
  assert.equal(readMetric({ ...ENDED(5), budgetWarnings: undefined }), null);
});

test('following a project, a budget passed while it is watched is told once', async (t) => {
  const [data, project] = [dataFolder(t), dataFolder(t)];
  putIn(project, '.emberdoor/config.json', {});
  putIn(project, '.emberdoor/metrics/events.jsonl', `${JSON.stringify(ENDED(1))}\n`);
  const said = [];
  t.after(watchRecord({ data, project, afterMs: AFTER, everyMs: 10, now: () => START + 5000, say: (text) => said.push(text) }));
  const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
  await wait(80);
  assert.deepEqual(said, []);
  fs.appendFileSync(path.join(project, '.emberdoor', 'metrics', 'events.jsonl'), `${JSON.stringify(ENDED(6, { basis: 'estimated' }))}\n`);
  await wait(200);
  assert.equal(said.length, 1);
  assert.match(said[0], /\(estimated\)/);
});

/** Repeatable numbers, so that a failure can be seen again. */
const dice = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

test('the quick count for the status line is the count of the whole office, whatever is in the record', (t) => {
  const kinds = ['PreToolUse', 'PostToolUse', 'PermissionRequest', 'PermissionRequest', 'SubagentStart', 'SubagentStop', 'Stop', 'PostToolBatch', 'SessionEnd', 'TaskCreated'];
  const counts = new Set();
  for (let seed = 1; seed <= 150; seed += 1) {
    const roll = dice(seed);
    const pick = (list) => list[Math.floor(roll() * list.length)];
    const events = Array.from({ length: 5 + Math.floor(roll() * 25) }, () => ({ ...line(Math.floor(roll() * 5000), pick(kinds), { tool_name: 'Bash', tool_use_id: pick(['x', 'y']) }), session_id: pick(['s-1', 's-2']), ...pick([{}, { agent_id: 'a-1' }, { agent_id: 'a-2' }]) }));
    const data = dataFolder(t);
    fs.writeFileSync(path.join(data, 'events.jsonl'), events.map((e) => `${JSON.stringify(e)}\n`).join(''));
    const now = START + 5_000_000;
    const slow = askedNow(view(readEvents(data).events.reduce(apply, emptyOffice()), now).sessions, now);
    assert.equal(askedCount({ data, now }), slow, `seed ${seed}`);
    counts.add(slow);
  }
  assert.ok(counts.size >= 3, 'the samples are not all alike');
});

test('a full record is counted without reading all its lines, as the whole office does, also when one session fills it', (t) => {
  const FULL = 19_000;
  const calls = (from) => Array.from({ length: FULL }, (_, i) => line(from + i / 10, i % 2 ? 'PostToolUse' : 'PreToolUse', { project: '0123456789abcdef', tool_name: 'Bash', tool_use_id: `toolu_${i >> 1}` }));
  const question = (seconds) => line(seconds, 'PermissionRequest', { tool_name: 'Bash', waiting_for: 'permission' });
  const now = START + 1_905_000;
  /** How many lines `work` parses. Its time does not repeat: the same count took from 7 to 52 ms on the Linux runners. */
  const parsed = (work, count) => {
    const { parse } = JSON;
    let lines = 0;
    JSON.parse = (...given) => { lines += 1; return parse(...given); };
    try { assert.equal(work(), count); } finally { JSON.parse = parse; }
    return lines;
  };
  for (const [name, events, count] of [['asked last', [...calls(0), question(1901)], 1], ['asked first, then at work', [question(0), ...calls(1)], 0]]) {
    const data = dataFolder(t);
    fs.writeFileSync(path.join(data, 'events.jsonl'), events.map((e) => `${JSON.stringify(e)}\n`).join(''));
    const whole = () => askedNow(view(readEvents(data).events.reduce(apply, emptyOffice()), now).sessions, now);
    assert.equal(parsed(whole, count), events.length, name);
    const quick = parsed(() => askedCount({ data, now }), count);
    assert.ok(quick <= 3, `${name}: ${quick} of ${events.length} lines are parsed`);
    const [all, one] = [cost(whole), cost(() => askedCount({ data, now }))];
    t.diagnostic(`${name}: a part of ${(one / all).toFixed(3)} of the processor time`);
    assert.ok(one < all / 4, `${name}: ${one} ms against ${all} ms`);
  }
});
