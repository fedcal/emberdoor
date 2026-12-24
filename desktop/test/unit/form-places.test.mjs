import { test } from 'node:test';
import assert from 'node:assert/strict';
import { replaceAt } from '../../src/core/at.mjs';
import { FORM } from '../../src/core/delivery-fields.mjs';
import { openForm } from '../../src/core/delivery-form.mjs';
import { fieldsInUse, placeOf, platformsIn, titleOf } from '../../src/core/form-places.mjs';
import { translator } from '../../src/locales/index.mjs';

const { draft: EMPTY } = openForm(null);
const group = (id) => FORM.find((one) => one.id === id);
const idsOf = (id, draft) => fieldsInUse(group(id), draft).map((field) => field.id);

test('every field of the form is found by its name, and nothing else is', () => {
  for (const { id, list, fields } of FORM) for (const field of fields) {
    const found = placeOf(list ? `${id}.12.${field.id}` : field.id);
    assert.deepEqual([found.group.id, found.field.id, found.index], [id, field.id, list ? 12 : null]);
  }
  assert.deepEqual([placeOf('components').field, placeOf('components').group.id], [null, 'components']);
  for (const other of ['', 'nowhere', 'environments.x.id', 'environments.1', 'environments.1.nothing', 'constructor']) assert.equal(placeOf(other), null, other);
});

test('away from its group a field says which item it is of, in both languages', () => {
  const [en, it] = ['en', 'it'].map((language) => translator(language));
  assert.equal(titleOf(en, 'environments.1.url'), 'Environment 2: Address');
  assert.equal(titleOf(it, 'approvers.production.0.accountId'), 'Chi approva la produzione, 1: Id dell’account');
  assert.equal(titleOf(en, 'components'), 'Components');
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

test('the platforms of the file are named once each', () => {
  assert.deepEqual(platformsIn(EMPTY), []);
  assert.deepEqual(platformsIn(replaceAt(replaceAt(replaceAt(EMPTY, 'forge.provider', 'github'), 'tracker.provider', 'github'), 'chat.provider', 'slack')), ['github', 'slack']);
});
