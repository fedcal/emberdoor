import { test } from 'node:test';
import assert from 'node:assert/strict';
import { replaceAt } from '../../src/core/at.mjs';
import { FORM } from '../../src/core/delivery-fields.mjs';
import { checkForm, openForm } from '../../src/core/delivery-form.mjs';
import { fieldsInUse, mayBeRepeated, placeOf, platformsIn, standing, titleOf } from '../../src/core/form-places.mjs';
import { translator } from '../../src/locales/index.mjs';

const { draft: EMPTY } = openForm(null);
const group = (id) => FORM.find((one) => one.id === id);
const idsOf = (id, draft) => fieldsInUse(group(id), draft).map((field) => field.id);

test('every field of the form is found by its name, and nothing else is', () => {
  for (const { id, list, fields } of FORM) for (const field of fields) {
    const found = placeOf(list ? `${id}.12.${field.id}` : field.id);
    assert.deepEqual([found.group.id, found.field.id, found.index, found.owners], [id, field.id, list ? 12 : null, []]);
  }
  assert.deepEqual([placeOf('components').field, placeOf('components').group.id], [null, 'components']);
  const inside = placeOf('environments.1.approvers.3.accountId');
  assert.deepEqual([inside.group.id, inside.field.id, inside.index, inside.owners.map((one) => [one.group.id, one.index])], ['approvers', 'accountId', 3, [['environments', 1]]]);
  assert.deepEqual([placeOf('environments.1.approvers').field, placeOf('environments.1.approvers').group.id], [null, 'approvers']);
  for (const other of ['', 'nowhere', 'environments.x.id', 'environments.1', 'environments.1.nothing', 'environments.1.approvers.0', 'components.1.approvers.0.accountId', 'approvers', 'constructor']) assert.equal(placeOf(other), null, other);
});

test('away from its group a field says which item it is of, in both languages', () => {
  const [en, it] = ['en', 'it'].map((language) => translator(language));
  assert.equal(titleOf(en, 'environments.1.url'), 'Environment 2: Address');
  assert.equal(titleOf(en, 'environments.1.approvers.0.accountId'), 'Environment 2, Approver 1: Id of the account');
  assert.equal(titleOf(it, 'environments.1.approvers.0.accountId'), 'Ambiente 2, Approvatore 1: Id dell’account');
  assert.equal(titleOf(en, 'environments.1.approvers'), 'Environment 2, Approvers');
  assert.equal(titleOf(en, 'components'), 'Components');
  assert.equal(titleOf(en, 'tenant'), 'Project: Identifier');
  assert.equal(titleOf(en, 'something.else'), 'something.else');
});

test('only the platform is asked until there is one, then what it needs, and a value is never hidden', () => {
  assert.deepEqual(idsOf('tracker', EMPTY), ['tracker.provider']);
  assert.deepEqual(idsOf('tracker', replaceAt(EMPTY, 'tracker.provider', 'jira')), ['tracker.provider', 'tracker.site', 'tracker.project', 'tracker.credentials.user', 'tracker.credentials.token']);
  const github = replaceAt(EMPTY, 'tracker.provider', 'github');
  assert.deepEqual(idsOf('tracker', github), ['tracker.provider', 'tracker.project', 'tracker.credentials.token']);
  assert.ok(idsOf('tracker', replaceAt(github, 'tracker.site', 'https://a.example')).includes('tracker.site'));
  assert.ok(idsOf('forge', replaceAt(EMPTY, 'forge.provider', 'github')).includes('forge.credentials.token'), 'one that no platform has to have is asked for all');
  assert.deepEqual(idsOf('limits', EMPTY), group('limits').fields.map(({ id }) => id));
});

test('an error about one value goes when that value is right, and the others stay until all is looked at again', () => {
  const wrong = [['tenant', 'slug'], ['tracker.provider', 'required'], ['components', 'at-least-one'], ['', 'hidden-secret']].map(([field, code]) => ({ field, code }));
  const left = (draft) => standing(wrong, draft).map(({ field }) => field);
  assert.deepEqual(left(replaceAt(EMPTY, 'tenant', 'Not good')), ['tenant', 'tracker.provider', 'components', '']);
  assert.deepEqual(left(replaceAt(replaceAt(EMPTY, 'tenant', 'rooms'), 'tracker.provider', 'jira')), ['components', '']);
  const made = (kind) => ({ ...EMPTY, components: [{ id: 'a', path: '.', stack: 'node', artifact: { kind, name: '' }, from: null }] });
  const half = [{ field: 'components.0.artifact.name', code: 'required' }];
  assert.deepEqual([standing(half, made('file')).length, standing(half, made('')).length], [1, 0], 'asked only for the sake of the field beside it');
  assert.deepEqual(standing([{ field: 'environments.0.role', code: 'one-production' }], { ...EMPTY, environments: [{ role: 'production' }] }).length, 1);
});

test('no error goes away before something is changed, whatever it is about', () => {
  const secret = ['ghp', 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8'].join('_');
  const environment = (id, role) => ({ id, label: '', role, url: '', approval: '', forgeEnvironment: '', approvers: [], from: null });
  const component = (id, stack, artifact = { kind: '', name: '' }) => ({ id, path: '.', stack, artifact, from: null });
  const drafts = [
    EMPTY,
    { ...EMPTY, tenant: 'x', components: [component('a', 'node'), component('a', 'custom'), component('b', 'node', { kind: 'container', name: 'pay' }), component('c', 'node', { kind: 'file', name: '' })], environments: [environment('live', 'production'), environment('live', 'production')] },
    replaceAt(replaceAt(EMPTY, 'tracker.site', 'https://a.example'), 'forge.credentials.token', secret),
    { ...EMPTY, components: Array.from({ length: 51 }, (_, i) => component(`c${i}`, 'node')) },
  ];
  const all = drafts.flatMap((draft) => { const errors = checkForm(draft, {}, { writing: true }); assert.deepEqual(standing(errors, draft), errors); return errors; });
  assert.deepEqual([...new Set(all.map(({ code }) => code))].sort(), ['at-least-one', 'container', 'custom','duplicate', 'many', 'one-production', 'required', 'secret']);
  const opened = openForm(JSON.stringify({ schema: 'tenant.v1', tenant: 'rooms', forge: { provider: 'github', credentials: { token: secret } } }));
  assert.ok(opened.errors.some(({ code }) => code === 'secret'));
  assert.deepEqual(standing(opened.errors, opened.draft), opened.errors, 'a credential in the file is said when it opens');
});

test('a value that looks like a password is not repeated away from its field', () => {
  const secret = ['ghp', 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8'].join('_');
  for (const [name, value, may] of [['forge.credentials.token', secret, false], ['forge.credentials.token', 'HUNTER2', false], ['forge.credentials.token', 'GITHUB_READ_TOKEN', true], ['chat.0.channel', secret, false], ['chat.0.channel', '#payments', true], ['nowhere', 'x', false]]) assert.equal(mayBeRepeated(name, value), may, name);
});

test('the platforms of the file are named once each', () => {
  assert.deepEqual(platformsIn(EMPTY), []);
  assert.deepEqual(platformsIn(replaceAt(replaceAt(replaceAt(EMPTY, 'forge.provider', 'github'), 'tracker.provider', 'github'), 'chat', [{ provider: 'slack' }, { provider: '' }, { provider: 'slack' }])), ['github', 'slack']);
});
