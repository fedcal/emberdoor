/** What the pages of the connection to Jira know without asking: names, commands to copy, and what an answer means (B-01, E-48, E-49). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardOf, commandFor, formFor, isLinked, PLUGIN_COMMANDS, PLUGIN_NAME, problemsOfForm, proposedNames, rightsOf, signInOf, splitKey, typedInto, whyOf } from '../../src/core/tasks/jira-link.mjs';
import { looksLikeKey, problemsOfSignIn } from '../../src/core/tasks/jira-task.mjs';
import { dayWordOf } from '../../src/core/when.mjs';

const SITE = 'esempio.atlassian.net';
const TOKEN = 'ATATT3xFfGF0aaaaaaaaaaaaaaaaaaaaaaa';
const LUCA = { email: 'luca@example.com', key: 'store:jira-esempio' };

test('the names that are proposed are right for every site, and what was kept takes their place', () => {
  assert.deepEqual(proposedNames(SITE), { store: 'jira-esempio', env: 'JIRA_ESEMPIO_KEY' });
  for (const own of ['a', '0', 'my-long-team', 'a1b2c3d4e5f6g7h8i9j0', 'x'.repeat(63)]) {
    const { names } = formFor({ site: `${own}.atlassian.net` });
    for (const place of ['store', 'env']) assert.deepEqual(problemsOfForm({ email: LUCA.email, place, names }), [], `${own} ${place}`);
  }
  assert.deepEqual(formFor({ site: SITE, email: LUCA.email, key: 'env:MINE' }), { email: LUCA.email, place: 'env', names: { store: 'jira-esempio', env: 'MINE' } });
  assert.deepEqual(problemsOfForm(formFor({ site: SITE })), ['email']);
  assert.deepEqual([splitKey('env:A_B'), signInOf({ email: ' a@b.it ', place: 'env', names: { env: ' A ' } })], [{ place: 'env', name: 'A_B' }, { email: 'a@b.it', key: 'env:A' }]);
});

test('what looks like the key gets into no field, and a name or an email does', () => {
  const start = formFor({ site: SITE, ...LUCA });
  for (const pasted of [TOKEN, ` ${TOKEN}\n`, 'ATATT', 'x'.repeat(60), `luca@example.com:${TOKEN}`]) {
    for (const field of ['email', 'name']) {
      const { form, isKey } = typedInto(start, field, pasted);
      assert.deepEqual([isKey, JSON.stringify(form).includes(pasted.trim())], [true, false], pasted);
      assert.equal(field === 'email' ? form.email : form.names.store, '', 'the field is empty at once');
    }
  }
  for (const [field, value] of [['name', 'jira-work'], ['email', `${'a'.repeat(50)}@a-long-name.example.com`]]) assert.equal(typedInto(start, field, value).isKey, false, value);
  assert.deepEqual(typedInto(start, 'place', 'env').form.place, 'env');
  assert.equal(typedInto(start, 'place', TOKEN).form, start);
  assert.deepEqual([looksLikeKey('jira-esempio'), looksLikeKey(TOKEN)], [false, true]);
});

test('a command to copy has only signs that no shell reads, and never the key', () => {
  assert.equal(commandFor('store', { platform: 'linux', ...LUCA }), 'secret-tool store --label=jira-esempio service jira-esempio account luca@example.com');
  assert.equal(commandFor('clear', { platform: 'linux', ...LUCA }), 'secret-tool clear service jira-esempio account luca@example.com');
  assert.equal(commandFor('store', { platform: 'darwin', ...LUCA }), 'security add-generic-password -s jira-esempio -a luca@example.com -w');
  const odd = { ...LUCA, email: "anna.d'elia@example.com" };
  assert.deepEqual(problemsOfSignIn(odd), [], 'the drawing takes this email');
  for (const given of [odd, { ...LUCA, key: 'env:A' }, { ...LUCA, key: 'store:a b' }, { ...LUCA, key: `store:${TOKEN}` }, { ...LUCA, email: 'josé@example.com' }]) assert.equal(commandFor('store', { platform: 'linux', ...given }), null, JSON.stringify(given));
  assert.equal(commandFor('delete', { platform: 'linux', ...LUCA }), null);
  assert.deepEqual([PLUGIN_NAME, PLUGIN_COMMANDS], ['emberdoor-pmo', ['/plugin install emberdoor-pmo@emberdoor', '/plugin enable emberdoor-pmo@emberdoor']]);
});

const said = (last, more = {}) => ({ state: 'found', site: SITE, project: 'PRE', ...LUCA, last, ...more });
const failed = (reason, detail = null, name = null) => ({ state: 'not-read', reason, detail, name });

test('the card says connected only after somebody answered, and trouble only when the key is the reason', () => {
  const cards = [
    [{ state: 'none' }, 'absent', undefined], [{ state: 'no-site' }, 'normal', undefined], [{ state: 'not-on-windows' }, 'normal', undefined], [said(null, { email: null, key: null }), 'normal', undefined],
    [said(null), 'unchecked', undefined], [said({ state: 'asked' }), 'unchecked', undefined], [said({ state: 'answered', name: 'Luca Conti' }), 'connected', undefined],
    [said(failed('not-signed-in', 'key-not-found')), 'trouble', 'missing'], [said(failed('not-signed-in', 'key-refused')), 'trouble', 'refused'],
    [said(failed('no-network')), 'unchecked', 'silent'], [said(failed('program-missing', 'plugin-missing')), 'unchecked', 'program'], [said(failed('too-many-requests')), 'unchecked', 'unfinished'],
  ];
  for (const [given, card, why] of cards) assert.deepEqual([cardOf(given).card, cardOf(given).why], [card, why], JSON.stringify(given));
});

test('"does not see the project" is said only when somebody answered: a site that is not there says the same words', () => {
  const [seen, nobody] = [failed('not-found-or-no-right', null, 'Luca Conti'), failed('not-found-or-no-right')];
  assert.deepEqual([whyOf(seen), isLinked(said(seen)), whyOf(nobody), isLinked(said(nobody))], ['blind', true, 'unfinished', false]);
});

test('a right that Jira did not speak of is not known, and changes the sentence above', () => {
  const all = (may) => ({ state: may, assignee: may, comment: may, create: may });
  assert.deepEqual([rightsOf(all(true)).kind, rightsOf(all(false)).kind, rightsOf(all('not-known')).kind, rightsOf({ ...all(true), create: 'not-known' }).kind, rightsOf({}).kind], ['said', 'read-only', 'not-known', 'not-known', 'not-known']);
  assert.deepEqual(rightsOf({ ...all(true), comment: false }).rights.map(({ name, may }) => `${name} ${may}`), ['read yes', 'state yes', 'assignee yes', 'comment no', 'create yes']);
});

test('today and yesterday are days of this computer', () => {
  const now = new Date(2026, 11, 25, 0, 30);
  assert.deepEqual([new Date(2026, 11, 25, 0, 1), new Date(2026, 11, 24, 23, 59), new Date(2026, 11, 23, 23, 59)].map((at) => dayWordOf(at.toISOString(), now)), ['today', 'yesterday', 'day']);
});
