/** The check of the connection, over the real program of the product and an invented Jira: only a press asks, and it can be stopped. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createJiraProgram } from '../../src/computer/tasks/jira-program.mjs';
import { createJiraSeen } from '../../src/computer/tasks/jira-seen.mjs';
import { commands as commandsOf } from '../../src/parts/jira/computer.mjs';
import { answers, FOLDER, withPages } from '../tasks/jira-pages.mjs';
import { fileOf, SIGN_IN, SITE } from '../tasks/jira.mjs';

const refused = { 'GET /myself': answers({}, 401) };

/** The commands of the part over one app, with what they copied and opened. */
function open(it, more = {}) {
  const [copied, opened] = [[], []];
  const given = { ...it.given, jiraSeen: createJiraSeen({ dataStore: it.given.dataStore }), copyText: (text) => copied.push(text), openListed: async (page) => opened.push(page), ...more };
  const jira = (own) => createJiraProgram(own, { startProgram: it.site.startProgram, now: it.site.now });
  return { run: it.run(commandsOf(given, { jira })), copied, opened, given };
}

test('to read what is known asks Jira nothing, and a check says who answered and what this account may do', withPages({}, async (it) => {
  const { run } = open(it);
  assert.deepEqual([(await run('jira.read')).last, it.site.asked.length], [null, 0]);
  const { said, isStopped } = await run('jira.check');
  assert.deepEqual([isStopped, said.last.state, said.last.name, said.last.can.state, said.last.can.create], [false, 'answered', 'Mia', true, true]);
  assert.deepEqual([(await run('jira.read')).last, it.site.asked.length], [said.last, 1], 'the page is shown again without asking');
  assert.ok(!JSON.stringify(said).includes('ATATT'));
}));

test('each way of failing is the one that happened, and what was kept stays', withPages({ faults: refused }, async (it) => {
  const { run } = open(it);
  const { said } = await run('jira.check');
  assert.deepEqual([said.last.reason, said.last.detail, said.email, said.key], ['not-signed-in', 'key-refused', SIGN_IN.email, SIGN_IN.key]);
}));

test('without an email there is nothing to check, and on Windows nothing is asked', withPages({ signIn: null }, async (it) => {
  const { run } = open(it);
  assert.deepEqual([(await run('jira.check')).said.last, it.site.asked.length], [null, 0]);
  const windows = open(it, { workbench: { describe: async () => ({ platform: 'win32' }) } });
  assert.deepEqual([await windows.run('jira.check'), it.site.asked.length], [{ said: { state: 'not-on-windows' }, isStopped: false }, 0]);
}));

test('a check can be stopped, and says nothing of the key then', withPages({}, async (it) => {
  let begun;
  const isAsked = new Promise((resolve) => { begun = resolve; });
  const jira = () => ({ abilities: (place, signal) => new Promise((resolve) => { signal.addEventListener('abort', () => resolve({ state: 'not-read', reason: 'stopped' })); begun(place); }) });
  const run = it.run(commandsOf({ ...it.given, copyText() {}, openListed() {} }, { jira }));
  const checking = run('jira.check');
  assert.equal(await isAsked, `${SITE}/PRE`);
  await run('jira.stop');
  assert.deepEqual([(await checking).isStopped, (await checking).said.last], [true, null]);
  await run('jira.stop');
}));

test('another email or key forgets who answered, and so does disconnecting', withPages({}, async (it) => {
  const { run } = open(it);
  await run('jira.check');
  assert.deepEqual(await run('jira.save', { site: SITE, email: 'other@example.com', key: 'store:other' }), { outcome: 'written' });
  assert.deepEqual([(await run('jira.read')).last, (await run('jira.read')).answeredAt], [null, null]);
  assert.deepEqual(await run('jira.forget', { site: SITE }), { outcome: 'forgotten' });
  assert.deepEqual([it.said.dialogs.map(({ button, no }) => [button, no].flat()), (await run('jira.read')).key], [[['confirm.jira.button', 'confirm.jira.no'], ['confirm.jira.forget.button', 'confirm.jira.forget.no']], null]);
}));

test('what was answered about another project of the site says nothing of this one, and what was said of the key does', withPages({}, async (it) => {
  let file = fileOf();
  const { run, given } = open(it, { delivery: { ...it.given.delivery, text: async () => file } });
  await run('jira.check');
  file = fileOf({ project: 'OPS' });
  assert.equal((await run('jira.read')).last.state, 'asked');
  given.jiraSeen.asking('abilities', { site: SITE, place: `${SITE}/PRE` })({ state: 'not-read', reason: 'not-signed-in', detail: 'key-refused' });
  assert.equal((await run('jira.read')).last.detail, 'key-refused');
}));

test('only a command that was made here is copied, and one page of ours is opened', withPages({}, async (it) => {
  const { run, copied, opened } = open(it);
  await run('jira.copy', { email: 'luca@example.com', key: 'store:jira-esempio', text: 'rm -rf /' });
  assert.deepEqual(copied, ['secret-tool store --label=jira-esempio service jira-esempio account luca@example.com']);
  for (const wrong of [{}, { email: "d'elia@example.com", key: 'store:a' }, { email: 'luca@example.com', key: 'env:A' }, { email: ['a'], key: 'store:a' }]) await assert.rejects(run('jira.copy', wrong), /unexpected/);
  await run('jira.keys');
  assert.deepEqual([copied.length, opened], [1, ['https://id.atlassian.com/manage-profile/security/api-tokens']]);
}));

test('a file with a site and no project of Jira is told apart', withPages({ file: fileOf({ project: 'not a key' }) }, async (it) => {
  assert.deepEqual(await open(it).run('jira.read', { project: FOLDER }), { state: 'no-project', site: SITE });
}));
