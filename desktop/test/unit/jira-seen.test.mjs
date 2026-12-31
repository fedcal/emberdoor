/** What the app remembers of the last answer of Jira, whichever part had asked. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ANSWERED, createJiraSeen } from '../../src/computer/tasks/jira-seen.mjs';
import { createJiraProgram } from '../../src/computer/tasks/jira-program.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { ALLOWED, answers } from '../tasks/jira-pages.mjs';
import { JIRA_PLACE, jiraApp, SITE } from '../tasks/jira.mjs';

const about = { site: SITE, place: JIRA_PLACE };
const AT = '2026-12-25T09:24:00.000Z';
const account = (name) => ({ state: 'ok', at: AT, value: { name, can: { state: true } } });
const refused = { state: 'not-read', reason: 'not-signed-in', detail: 'key-refused' };

function open(memory = createMemoryStore()) {
  const seen = createJiraSeen({ dataStore: memory.store }, { now: () => new Date(AT) });
  return { memory, seen, tell: (name, answer) => seen.asking(name, about)(answer) };
}

test('who answered is kept in memory alone: only a time is written', async () => {
  const { memory, seen, tell } = open();
  assert.deepEqual(await seen.of(SITE), { last: null, answeredAt: null });
  tell('abilities', account('Luca Conti'));
  assert.deepEqual(await seen.of(SITE), { last: { state: 'answered', place: JIRA_PLACE, at: AT, name: 'Luca Conti', can: { state: true } }, answeredAt: AT });
  assert.deepEqual((await memory.store.read(ANSWERED, SITE)).content, { format: 1, id: SITE, value: { at: AT } });
  assert.deepEqual(await open(memory).seen.of(SITE), { last: null, answeredAt: AT }, 'after the app was opened again');
});

test('the name of the account is cleaned before it is remembered: nothing in it turns the text around or hides', async () => {
  const { seen, tell } = open();
  const last = async () => (await seen.of(SITE)).last;
  tell('abilities', account('Luca\u202eitnoC\u200b'));
  assert.equal((await last()).name, 'Luca\uFFFDitnoC\uFFFD');
  tell('abilities', { state: 'not-read', reason: 'not-found-or-no-right', at: AT, name: 'Mia\nRossi' });
  assert.equal((await last()).name, 'Mia\uFFFDRossi');
  tell('abilities', { state: 'not-read', reason: 'no-network' });
  assert.equal((await last()).name, null);
});

test('a list that goes well does not say who it was, and ends a trouble; one that fails for the key begins it', async () => {
  const { seen, tell } = open();
  const last = async () => (await seen.of(SITE)).last;
  tell('list', { state: 'ok', at: AT, value: [] });
  assert.equal((await last()).state, 'asked');
  tell('list', refused);
  assert.deepEqual([(await last()).state, (await last()).detail], ['not-read', 'key-refused']);
  tell('read', { state: 'not-read', reason: 'not-found-or-no-right' });
  tell('abilities', { state: 'not-read', reason: 'stopped' });
  assert.equal((await last()).detail, 'key-refused', 'a task that is not there, and a stop, say nothing of the connection');
  tell('list', { state: 'ok', at: AT, value: [] });
  assert.equal((await last()).state, 'asked');
});

test('an answer to the account before is about nobody when it comes late', async () => {
  const { memory, seen, tell } = open();
  tell('abilities', account('Luca Conti'));
  const late = seen.asking('abilities', about);
  await seen.clear(SITE);
  late(account('Luca Conti'));
  late(refused);
  assert.deepEqual([await seen.of(SITE), (await memory.store.read(ANSWERED, SITE)).state], [{ last: null, answeredAt: null }, 'absent']);
});

test('a store that cannot be written loses the time and nothing else', async () => {
  const seen = createJiraSeen({ dataStore: { ...createMemoryStore().store, write: async () => { throw new Error('full'); } } });
  seen.asking('abilities', about)(account('Luca Conti'));
  assert.equal((await seen.of(SITE)).last.name, 'Luca Conti');
});

test('the program tells it of every question, and who answered is known also when the project is not seen', async () => {
  for (const [faults, wanted] of [[ALLOWED, ['answered', 'Mia', null]], [{ 'GET /mypermissions': answers({ errorMessages: ['no project'] }, 404) }, ['not-read', 'Mia', 'not-found-or-no-right']]]) {
    const app = await jiraApp({ faults });
    try {
      const { seen } = open(app.memory);
      await createJiraProgram({ ...app.given, jiraSeen: seen }, { startProgram: app.startProgram, now: app.now }).abilities(JIRA_PLACE);
      const { last } = await seen.of(SITE);
      assert.deepEqual([last.state, last.name, last.reason ?? null], wanted);
    } finally { app.close(); }
  }
});
