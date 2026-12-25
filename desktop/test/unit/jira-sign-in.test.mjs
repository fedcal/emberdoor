/** Under which name the key for Jira is kept: given by the person, for one site, after a question that says all of it. And what the connections say of it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { whyShown } from '../../src/core/connection.mjs';
import { signInFrom } from '../../src/core/tasks/jira-task.mjs';
import { createCommands } from '../../src/main/commands.mjs';
import { EVERY_PART } from '../../src/parts/index.mjs';
import connectWords from '../../src/parts/connect/words.mjs';
import words from '../../src/parts/jira/words.mjs';
import { testHost } from '../host.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { fileOf, SIGN_IN, SITE } from '../tasks/jira.mjs';

const PART = EVERY_PART.filter(({ id }) => ['project', 'jira'].includes(id));
const KEY = 'ATATT3xFfGF0aaaaaaaaaaaaaaaaaaaaaaa';
const ASK = { project: '/work/orders', site: SITE, ...SIGN_IN };

async function open({ file = fileOf(), yes = () => true, during = () => {}, platform = 'linux' } = {}) {
  const [memory, dialogs, now] = [createMemoryStore(), [], { file }];
  const askToConfirm = async (dialog) => { dialogs.push(dialog); await during(now); return yes(); };
  const commands = await createCommands(PART, testHost({ workbench: { describe: async () => ({ platform }) }, cycle: { read: async () => null }, dataStore: memory.store, delivery: { read: async () => ({}), text: async () => now.file }, askToConfirm, chooseFolder: async () => '/work/orders' }));
  await commands['project.choose']();
  return { commands, dialogs, now, stored: async () => (await memory.store.read('jira', SITE)).content };
}

test('the name is kept for the site of the project, after a question with the site, the email and the name', async () => {
  const { commands, dialogs, stored } = await open();
  assert.deepEqual(await commands['jira.read']({ project: '/work/orders' }), { state: 'found', site: SITE, project: 'PRE', platform: 'linux', email: null, key: null, last: null, answeredAt: null });
  assert.deepEqual(await commands['jira.save'](ASK), { outcome: 'written' });
  assert.deepEqual(dialogs[0].lines.slice(0, 3).map(([, values]) => Object.values(values)[0]), [SITE, SIGN_IN.email, SIGN_IN.key.split(':')[1]]);
  assert.deepEqual(signInFrom(await stored(), SITE), SIGN_IN, 'in the form that the program is given');
  assert.deepEqual(await commands['jira.read']({ project: '/work/orders' }), { state: 'found', site: SITE, project: 'PRE', platform: 'linux', ...SIGN_IN, last: null, answeredAt: null });
});

test('a key in the place of its name, another site and a no keep nothing', async () => {
  const { commands, dialogs, now, stored } = await open();
  const refused = await commands['jira.save']({ ...ASK, key: KEY });
  assert.deepEqual(refused, { outcome: 'refused', problems: ['key'] });
  await assert.rejects(commands['jira.save']({ ...ASK, email: 7 }), /unexpected/);
  now.file = fileOf({ site: 'https://other.atlassian.net' });
  assert.deepEqual(await commands['jira.save'](ASK), { outcome: 'other-site' }, 'the file was changed after the page was read');
  assert.equal((await commands['jira.read']({ project: '/work/orders' })).key, null);
  assert.deepEqual([dialogs.length, await stored()], [0, null]);
  const no = await open({ yes: () => false });
  assert.deepEqual([await no.commands['jira.save'](ASK), await no.stored()], [{ outcome: 'cancelled' }, null]);
  for (const [file, state] of [[null, 'none'], [fileOf({ site: 'https://jira.example.com' }), 'no-site']]) assert.deepEqual(await (await open({ file })).commands['jira.read']({ project: '/work/orders' }), { state });
});

test('an email that is not whole, or that hides something, is refused, and an unusual one is taken', async () => {
  const { commands, dialogs } = await open();
  for (const email of ['', 'me', 'me@example', 'me @example.com', 'a:b@example.com', 'a\nb@example.com', 'a\u200bb@example.com', 'a\u202eb@example.com', '-a@example.com', 'a@-example.com', 'a@example.com$(id)', 'a@exa`id`.com', `me@${KEY}.com`]) assert.deepEqual(await commands['jira.save']({ ...ASK, email }), { outcome: 'refused', problems: ['email'] }, email);
  assert.equal(dialogs.length, 0);
  for (const email of ['mia.rossi+jira@example.co.uk', 'mia_rossi-2@example.com', 'josé@example.com', "anna.d'elia@example.com"]) assert.deepEqual(await commands['jira.save']({ ...ASK, email }), { outcome: 'written' }, email);
});

test('to disconnect takes the email and the name away for this site, after a question, and nothing else', async () => {
  const { commands, dialogs, stored } = await open();
  const forget = (more = {}) => commands['jira.forget']({ project: '/work/orders', site: SITE, ...more });
  assert.deepEqual([await forget(), dialogs.length], [{ outcome: 'nothing' }, 0]);
  await commands['jira.save'](ASK);
  assert.deepEqual([await forget({ site: 'other.atlassian.net' }), dialogs.length], [{ outcome: 'other-site' }, 1]);
  assert.deepEqual(await forget(), { outcome: 'forgotten' });
  assert.deepEqual([dialogs[1].lines[0], await stored()], [['confirm.jira.forget.what'], null]);
  assert.equal((await commands['jira.read']({ project: '/work/orders' })).key, null);
  await assert.rejects(forget({ site: 7 }), /unexpected/);
  let agreed = true;
  const no = await open({ yes: () => agreed });
  await no.commands['jira.save'](ASK);
  agreed = false;
  assert.deepEqual([await no.commands['jira.forget']({ project: '/work/orders', site: SITE }), signInFrom(await no.stored(), SITE)], [{ outcome: 'cancelled' }, SIGN_IN]);
});

test('on Windows nothing is asked for and nothing is kept', async () => {
  const { commands, dialogs, stored } = await open({ platform: 'win32' });
  assert.deepEqual([await commands['jira.read']({ project: '/work/orders' }), await commands['jira.save'](ASK), dialogs.length, await stored()], [{ state: 'not-on-windows' }, { outcome: 'not-on-windows' }, 0, null]);
});

test('the connections say that the app reads Jira only in a build that does', () => {
  const always = EVERY_PART.filter(({ id }) => id === 'connect');
  assert.deepEqual([whyShown('jira', 'no-check', EVERY_PART), whyShown('jira', 'no-check', always), whyShown('slack', 'no-check', EVERY_PART), whyShown('github', 'check-passed', EVERY_PART)], ['by-key-name', 'no-check', 'no-check', 'check-passed']);
  for (const language of ['en', 'it']) assert.ok('connect.why.by-key-name' in connectWords[language]);
  assert.deepEqual(Object.keys(words.en), Object.keys(words.it));
});
