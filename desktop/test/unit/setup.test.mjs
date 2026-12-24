import { test } from 'node:test';
import assert from 'node:assert/strict';
import { replaceAt } from '../../src/core/at.mjs';
import { emptyConfig } from '../../src/core/config.mjs';
import { setupOf } from '../../src/core/setup.mjs';

const repository = (url) => replaceAt(emptyConfig(), 'tools.repository.url', url);

test('what is written and what is missing, with the place and the name of the credential', () => {
  const nothing = setupOf('jira', emptyConfig());
  assert.deepEqual(nothing, { written: [], missing: ['tools.jira.site', 'tools.jira.project', 'tools.jira.credential.store'], credential: null });
  const config = replaceAt(replaceAt(emptyConfig(), 'tools.jira.project', 'PAY'), 'tools.jira.credential', { store: 'keychain', name: 'jira-token' });
  assert.deepEqual(setupOf('jira', config), { written: [{ field: 'tools.jira.project', value: 'PAY' }], missing: ['tools.jira.site'], credential: { field: 'tools.jira.credential', store: 'keychain', name: 'jira-token' } });
});

test('a repository belongs to the guide of its site, and one on another site could be of either', () => {
  assert.equal(setupOf('github', repository('https://github.com/acme/pay')).written.length, 1);
  assert.equal(setupOf('gitlab', repository('https://github.com/acme/pay')), null);
  for (const guide of ['github', 'gitlab']) assert.equal(setupOf(guide, repository('https://git.acme.example/pay')).written.length, 1, guide);
  assert.equal(setupOf('github', repository('not an address')).written.length, 1);
});

test('nothing is said of a platform that has no place in the configuration, or before it is read', () => {
  for (const [guide, config] of [['linear', emptyConfig()], ['constructor', emptyConfig()], ['toString', emptyConfig()], ['jira', null]]) assert.equal(setupOf(guide, config), null, guide);
});
