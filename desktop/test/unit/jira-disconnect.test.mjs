/** Taking away what is kept for a site of Jira, also for one that the project does not name any more, and what stops with it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ANSWERED, createJiraSeen } from '../../src/computer/tasks/jira-seen.mjs';
import { createJiraProgram } from '../../src/computer/tasks/jira-program.mjs';
import { CommandError } from '../../src/core/command-error.mjs';
import { signInsBeside } from '../../src/core/tasks/jira-task.mjs';
import { commands as commandsOf } from '../../src/parts/jira/computer.mjs';
import { FOLDER, JIRA_PLACE, JIRA_TASK, ME, withPages } from '../tasks/jira-pages.mjs';
import { fileOf, SIGN_IN, SITE } from '../tasks/jira.mjs';

const OTHER = 'other.atlassian.net';
const LUCA = { email: 'luca@example.com', key: 'store:jira-other' };
const kept = (site, value) => ({ format: 1, id: site, value });
const keep = (it, site, value) => it.given.dataStore.write('jira', site, kept(site, value));
const storedOf = async (it, site) => (await it.given.dataStore.read('jira', site)).state;

function open(it, { jira, ...more } = {}) {
  const given = { ...it.given, jiraSeen: createJiraSeen({ dataStore: it.given.dataStore }), copyText() {}, openListed() {}, ...more };
  return { given, run: it.run(commandsOf(given, { jira: jira ?? ((own) => createJiraProgram(own, { startProgram: it.site.startProgram, now: it.site.now })) })) };
}

/** A check that goes on until it is stopped. `begun` is there once Jira was asked, and `signals` has what can stop each one. */
function endless() {
  const signals = [];
  let start;
  const begun = new Promise((resolve) => { start = resolve; });
  const abilities = (place, signal) => new Promise((resolve) => { signals.push(signal); signal.addEventListener('abort', () => resolve({ state: 'not-read', reason: 'stopped' })); start(); });
  return { begun, signals, jira: () => ({ abilities }) };
}

/* ---------------------------------------------------------------- the sites that the project does not name */

test('of what is kept, the sites beside one are listed by name; one that cannot be read has no email, and what is no site is left out', () => {
  const all = [kept('zeta.atlassian.net', LUCA), kept(SITE, SIGN_IN), { format: 9, id: 'newer.atlassian.net', value: {} }, kept('evil.example.com', LUCA), kept('a\u202eb.atlassian.net', LUCA), { value: LUCA }];
  assert.deepEqual(signInsBeside(all, SITE), [{ site: 'newer.atlassian.net', email: null, key: null }, { site: 'zeta.atlassian.net', ...LUCA }]);
  assert.deepEqual(signInsBeside(all, null).map(({ site }) => site), [SITE, 'newer.atlassian.net', 'zeta.atlassian.net']);
});

test('a site that the file of the project does not name any more is listed, whatever that file says now', withPages({}, async (it) => {
  let file = fileOf();
  const { run } = open(it, { delivery: { ...it.given.delivery, text: async () => file } });
  assert.equal((await run('jira.read')).others, undefined, 'the site of the project is not one of the others');
  for (const now of [fileOf({ site: `https://${OTHER}` }), fileOf({ site: 'https://jira.example.com' }), '{}']) {
    file = now;
    const { others, platform } = await run('jira.read');
    assert.deepEqual([others, platform], [[{ site: SITE, ...SIGN_IN }], 'linux'], now);
  }
}));

test('it is disconnected after a question that names it, and the site of the project stays', withPages({}, async (it) => {
  await keep(it, OTHER, LUCA);
  const { run } = open(it);
  it.said.answers.push(false);
  assert.deepEqual([await run('jira.forget', { site: OTHER }), await storedOf(it, OTHER)], [{ outcome: 'cancelled' }, 'found']);
  assert.deepEqual([await run('jira.forget', { site: OTHER }), await storedOf(it, OTHER), await storedOf(it, SITE)], [{ outcome: 'forgotten' }, 'absent', 'found']);
  assert.deepEqual(it.said.dialogs[1].lines[1], ['confirm.jira.forget.site', { site: OTHER }]);
  assert.equal((await run('jira.read')).others, undefined);
}));

test('a site that is not kept is refused without a question', withPages({}, async (it) => {
  const { run } = open(it);
  assert.deepEqual([await run('jira.forget', { site: OTHER }), it.said.dialogs.length], [{ outcome: 'other-site' }, 0]);
}));

/* ---------------------------------------------------------------- what stops with it */

test('disconnecting stops a check that is under way, and only after the yes', withPages({}, async (it) => {
  const { begun, signals, jira } = endless();
  const { run } = open(it, { jira });
  const checking = run('jira.check');
  await begun;
  it.said.answers.push(false);
  await run('jira.forget', { site: SITE });
  assert.equal(signals[0].aborted, false, 'a no stops nothing');
  await run('jira.forget', { site: SITE });
  assert.equal(signals[0].aborted, true);
  const { said, isStopped } = await checking;
  assert.deepEqual([isStopped, said.email, said.last], [true, null, null]);
}));

test('disconnecting another site leaves the check of this one alone', withPages({}, async (it) => {
  await keep(it, OTHER, LUCA);
  const { begun, signals, jira } = endless();
  const { run } = open(it, { jira });
  const checking = run('jira.check');
  await begun;
  await run('jira.forget', { site: OTHER });
  assert.equal(signals[0].aborted, false);
  await run('jira.stop');
  assert.equal((await checking).isStopped, true);
}));

test('a write that is under way goes on to its end, whatever is disconnected', withPages({}, async (it) => {
  let begin;
  let release;
  const [begun, released] = [new Promise((resolve) => { begin = resolve; }), new Promise((resolve) => { release = resolve; })];
  const signals = [];
  /** One program for the page and for the writes, so a stop that went too far would be seen here. */
  const program = createJiraProgram(it.given, { now: it.site.now, isRunning: () => false, startProgram: async (file, args, how) => {
    if (how.input && JSON.parse(how.input).do === 'write') { signals.push(how.signal); begin(); await released; }
    return it.site.startProgram(file, args, how);
  } });
  const { run } = open(it, { jira: () => program });
  const change = { kind: 'assignee', place: JIRA_PLACE, target: JIRA_TASK, with: { from: null, to: ME }, because: '' };
  const { calls: [call], account } = await program.writes.plan({ change, done: [], task: null, writeId: 'w' });
  const writing = program.writes.write({ change, writeId: 'w-11111111-2222-3333', account, done: [], call, sentAt: null }, () => {});
  await begun;
  assert.deepEqual(await run('jira.forget', { site: SITE }), { outcome: 'forgotten' });
  assert.ok(signals.length === 1 && !signals[0]?.aborted);
  release();
  assert.deepEqual([(await writing).outcome, it.site.jira.assignee], ['done', ME]);
}));

/* ---------------------------------------------------------------- what protects it */

test('a project that was closed while the question was there keeps nothing and takes nothing away', withPages({}, async (it) => {
  let isOpen = true;
  const seen = () => { if (!isOpen) throw new CommandError('other-project'); return FOLDER; };
  const { run } = open(it, { project: { ...it.given.project, seen }, askToConfirm: async () => { isOpen = false; return true; } });
  await assert.rejects(run('jira.save', { site: SITE, ...LUCA }), /other-project/);
  assert.deepEqual((await it.given.dataStore.read('jira', SITE)).content.value, SIGN_IN);
  isOpen = true;
  await assert.rejects(run('jira.forget', { site: SITE }), /other-project/);
  assert.equal(await storedOf(it, SITE), 'found');
}));

test('disconnecting leaves nothing of the last answer, neither here nor on the disk', withPages({}, async (it) => {
  const { run, given } = open(it);
  await run('jira.check');
  assert.equal((await given.dataStore.read(ANSWERED, SITE)).state, 'found');
  await run('jira.forget', { site: SITE });
  assert.equal((await given.dataStore.read(ANSWERED, SITE)).state, 'absent');
  assert.deepEqual(await given.jiraSeen.of(SITE), { last: null, answeredAt: null });
}));

test('another project that is opened ends the check of this one', withPages({}, async (it) => {
  const left = new AbortController();
  const { begun, jira } = endless();
  const { run } = open(it, { jira, project: { ...it.given.project, left: () => left.signal } });
  const checking = run('jira.check');
  await begun;
  left.abort();
  const late = new Promise((resolve) => { setTimeout(resolve, 2000, 'it goes on').unref(); });
  assert.equal((await Promise.race([checking, late])).isStopped, true);
}));

test('Jira is asked ten times in a minute at most: each time the system may ask to unlock the store', withPages({}, async (it) => {
  let asked = 0;
  const { run } = open(it, { jira: () => ({ abilities: async () => { asked += 1; return { state: 'not-read', reason: 'no-network' }; } }) });
  for (let i = 0; i < 10; i += 1) await run('jira.check');
  await assert.rejects(run('jira.check'), /too-often/);
  assert.equal(asked, 10);
}));
