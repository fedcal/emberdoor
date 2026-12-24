import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyConfig, validateConfig, looksLikeSecret } from '../../src/core/config.mjs';

const good = () => ({
  tenant: { name: 'Acme Payments', id: 'acme-payments' },
  tools: {
    jira: { site: 'https://acme.atlassian.net', project: 'PAY', credential: 'keychain:jira' },
    slack: { channel: '#pay-delivery', credential: '' },
    teams: { channel: '', credential: '' },
    repository: { url: 'https://github.com/acme/payments', credential: 'env:GITHUB_TOKEN' },
  },
  environments: {
    development: { url: 'http://localhost:8080', credential: '' },
    acceptance: { url: 'https://uat.acme.example', credential: 'vault:kv/uat' },
    production: { url: 'https://acme.example', credential: 'op://prod/deploy/token' },
  },
  approvers: [{ name: 'Bianca Neri', contact: 'bianca@acme.example' }],
});
const codes = (r) => Object.fromEntries(r.errors.map((e) => [e.field, e.code]));

test('a complete configuration is valid and comes back unchanged', () => {
  const r = validateConfig(good());
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.value, { schema: 1, ...good() });
});

test('an empty configuration names every required field', () => {
  assert.deepEqual(codes(validateConfig(emptyConfig())), { 'tenant.name': 'required', 'tenant.id': 'required' });
});

test('the input is not changed, unknown keys are dropped, and __proto__ has no effect', () => {
  const input = JSON.parse(JSON.stringify(good()).replace('"tenant":{', '"tenant":{"__proto__":{"admin":true},"extra":1,'));
  const before = JSON.stringify(input);
  const r = validateConfig(input);
  assert.equal(JSON.stringify(input), before);
  assert.deepEqual(Object.keys(r.value.tenant), ['name', 'id']);
  assert.equal(r.value.tenant.admin, undefined);
});

test('a value of the wrong type is an error, never a crash', () => {
  for (const bad of [null, 3, 'x', [], { tenant: 1, approvers: 'me' }, { tenant: { name: {} }, tools: [], environments: null }]) {
    const r = validateConfig(bad);
    assert.ok(r.errors.length > 0, JSON.stringify(bad));
    assert.equal(r.value, null);
  }
  assert.equal(codes(validateConfig({ ...good(), approvers: 'me' })).approvers, 'type');
});

test('the tenant identifier is a plain slug', () => {
  for (const id of ['Acme', '../etc', 'a b', '-a', 'a'.repeat(64)]) {
    assert.equal(codes(validateConfig({ ...good(), tenant: { name: 'x', id } }))['tenant.id'], 'slug', id);
  }
});

test('acceptance and production need https; http is accepted only for this computer in development', () => {
  const env = (development, acceptance, production) => codes(validateConfig({
    ...good(),
    environments: {
      development: { url: development, credential: '' }, acceptance: { url: acceptance, credential: '' }, production: { url: production, credential: '' },
    },
  }));
  assert.deepEqual(env('http://127.0.0.1:3000', 'https://a.example', 'https://b.example'), {});
  assert.equal(env('http://dev.example', 'https://a.example', 'https://b.example')['environments.development.url'], 'https');
  assert.equal(env('', 'http://localhost', 'https://b.example')['environments.acceptance.url'], 'https');
  assert.equal(env('', '', 'javascript:alert(1)')['environments.production.url'], 'https');
  assert.equal(env('', '', 'not a url')['environments.production.url'], 'url');
});

test('an address that carries a user name or a password is refused', () => {
  const c = good();
  c.tools.repository.url = 'https://user:pw@github.com/acme/payments';
  assert.equal(codes(validateConfig(c))['tools.repository.url'], 'secret');
});

test('two environments cannot share one address', () => {
  const c = good();
  c.environments.acceptance.url = 'https://acme.example/';
  assert.equal(codes(validateConfig(c))['environments.production.url'], 'duplicate');
});

test('production needs at least one approver', () => {
  assert.equal(codes(validateConfig({ ...good(), approvers: [] })).approvers, 'approver-needed');
});

test('approvers need a name, and the same person cannot be listed twice', () => {
  const r = validateConfig({ ...good(), approvers: [{ name: '', contact: 'a@b.example' }, { name: 'X', contact: 'c@d.example' }, { name: 'Y', contact: 'C@D.example' }] });
  assert.equal(codes(r)['approvers.0.name'], 'required');
  assert.equal(codes(r)['approvers.2.contact'], 'duplicate');
});

test('a credential is a reference to where it is kept, never the credential', () => {
  const c = good();
  c.environments.production.credential = 'hunter2';
  assert.equal(codes(validateConfig(c))['environments.production.credential'], 'reference');
});

// Built by concatenation: the credential scan in CI reads every tracked file, this one included.
const SECRETS = [
  'gh' + 'p_' + 'a'.repeat(36), 'github_' + 'pat_' + 'A1'.repeat(20), 'xo' + 'xb-' + '1234567890-abcdef', 'AK' + 'IA' + 'ABCDEFGHIJKLMNOP',
  'sk-' + 'ant-' + 'x'.repeat(24), 'ATA' + 'TT3' + 'x'.repeat(30), '-----BEGIN ' + 'PRIVATE KEY-----', 'eyJ' + 'hbGciOiJI.eyJ' + 'zdWIiOiIx.c2lnbmF0dXJl',
];

test('something that looks like a credential is refused in every text field', () => {
  for (const s of SECRETS) {
    assert.equal(looksLikeSecret(s), true, s.slice(0, 8));
    const c = good();
    c.tenant.name = s;
    c.tools.slack.channel = s;
    c.environments.production.credential = `keychain:${s}`;
    const got = codes(validateConfig(c));
    assert.equal(got['tenant.name'], 'secret');
    assert.equal(got['tools.slack.channel'], 'secret');
    assert.equal(got['environments.production.credential'], 'secret');
  }
  assert.equal(looksLikeSecret('Bianca Neri'), false);
});

test('an error never repeats the value that was typed', () => {
  const c = good();
  c.tools.jira.credential = SECRETS[0];
  assert.ok(!JSON.stringify(validateConfig(c)).includes(SECRETS[0]));
});
