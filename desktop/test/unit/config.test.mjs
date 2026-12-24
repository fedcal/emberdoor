import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyConfig, validateConfig } from '../../src/core/config.mjs';
import { STORES } from '../../src/core/credential-stores.mjs';
import { PLATFORMS } from '../../src/core/platforms.mjs';
import { looksLikeSecret } from '../../src/core/secrets.mjs';
import { replaceAt } from '../../src/core/at.mjs';

const none = { store: '', name: '' };
const good = () => ({
  tenant: { name: 'Acme Payments', id: 'acme-payments' },
  tools: {
    jira: { site: 'https://acme.atlassian.net', project: 'PAY', credential: { store: 'keychain', name: 'jira-token' } },
    slack: { channel: '#pay-delivery', credential: none },
    teams: { channel: '', credential: none },
    repository: { url: 'https://github.com/acme/payments', credential: { store: 'env', name: 'GITHUB_TOKEN' } },
  },
  environments: [
    { name: 'development', url: 'http://localhost:8080', needsApproval: false, credential: none },
    { name: 'collaudo', url: 'https://uat.acme.example', needsApproval: false, credential: { store: 'vault', name: 'kv/uat' } },
    { name: 'production', url: 'https://acme.example', needsApproval: true, credential: { store: 'op', name: 'Prod vault/deploy/token' } },
  ],
  approvers: [{ name: 'Bianca Neri', contact: 'bianca@acme.example' }],
});
const codes = (r) => Object.fromEntries(r.errors.map((e) => [e.field, e.code]));

test('a complete configuration is valid and comes back unchanged', () => {
  const r = validateConfig(good());
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.value, good());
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

test('an address needs https; http is accepted only for this computer, where no approval is needed', () => {
  const env = (...urls) => codes(validateConfig({ ...good(), environments: urls.map((url, i) => ({ name: `env ${i}`, url, needsApproval: i === 2 })) }));
  assert.deepEqual(env('http://127.0.0.1:3000', 'https://a.example', 'https://b.example'), {});
  assert.equal(env('http://dev.example', 'https://a.example', 'https://b.example')['environments.0.url'], 'https');
  assert.equal(env('', '', 'http://localhost')['environments.2.url'], 'https');
  assert.equal(env('', '', 'javascript:alert(1)')['environments.2.url'], 'https');
  assert.equal(env('', '', 'not a url')['environments.2.url'], 'url');
});

test('environments can be any number with any names, kept in their order', () => {
  const names = ['sviluppo', 'collaudo', 'pre-produzione', 'produzione Italia', 'produzione UE'];
  const environments = names.map((name, i) => ({ name, url: `https://e${i}.example`, needsApproval: i > 2, credential: none }));
  assert.deepEqual(validateConfig({ ...good(), environments }).value.environments, environments);
  assert.deepEqual(validateConfig({ ...good(), environments: [] }).value.environments, []);
  assert.equal(codes(validateConfig({ ...good(), environments: [environments[0], { name: 'Sviluppo' }] }))['environments.1.name'], 'duplicate');
  assert.equal(codes(validateConfig({ ...good(), environments: Array(51).fill({ name: 'x' }) })).environments, 'long');
});

test('a new platform is one entry: its fields are read, checked and kept with no other change', () => {
  const linear = { id: 'linear', fields: [{ id: 'workspace', kind: 'address' }, { id: 'team', kind: 'jira-key' }] };
  const platforms = [...PLATFORMS, linear];
  assert.deepEqual(emptyConfig(platforms).tools.linear, { workspace: '', team: '', credential: none });
  const values = { workspace: 'https://linear.example/acme', team: 'PAY', credential: { store: 'env', name: 'LINEAR_TOKEN' } };
  assert.deepEqual(validateConfig({ ...good(), tools: { ...good().tools, linear: values } }, platforms).value.tools.linear, values);
  assert.deepEqual(codes(validateConfig({ ...good(), tools: { ...good().tools, linear: { workspace: 'http://x', team: 'no' } } }, platforms)), { 'tools.linear.workspace': 'https', 'tools.linear.team': 'jira-project' });
});

test('an address that carries a user name or a password is refused', () => {
  const c = good();
  c.tools.repository.url = 'https://user:pw@github.com/acme/payments';
  assert.equal(codes(validateConfig(c))['tools.repository.url'], 'secret');
});

test('two environments cannot share one address', () => {
  const c = good();
  c.environments[1].url = 'https://acme.example/';
  assert.equal(codes(validateConfig(c))['environments.2.url'], 'duplicate');
});

test('an environment that needs an approval needs at least one approver', () => {
  assert.equal(codes(validateConfig({ ...good(), approvers: [] })).approvers, 'approver-needed');
});

test('approvers need a name, and the same person cannot be listed twice', () => {
  const r = validateConfig({ ...good(), approvers: [{ name: '', contact: 'a@b.example' }, { name: 'X', contact: 'c@d.example' }, { name: 'Y', contact: 'C@D.example' }] });
  assert.equal(codes(r)['approvers.0.name'], 'required');
  assert.equal(codes(r)['approvers.2.contact'], 'duplicate');
});

test('a credential is a place from the list and a name in the form of that place', () => {
  const said = (credential) => { const c = good(); c.tools.jira.credential = credential; return codes(validateConfig(c)); };
  for (const [store, name] of [['env', 'JIRA_TOKEN'], ['keychain', 'jira-token'], ['op', 'Team vault/Jira/token'], ['vault', 'kv/uat/jira'], ['aws-sm', 'prod/JiraToken2'], ['azure-kv', 'jira-token'], ['gcp-sm', 'jira_token']]) assert.deepEqual(said({ store, name }), {}, `${store} ${name}`);
  assert.deepEqual(said({ store: 'env', name: 'jira token' }), { 'tools.jira.credential.name': 'variable' });
  assert.deepEqual(said({ store: 'keychain', name: 'hunter2' }), { 'tools.jira.credential.name': 'entry' });
  assert.deepEqual(said({ store: 'op', name: 'token' }), { 'tools.jira.credential.name': 'item' });
  assert.deepEqual(said({ store: 'keychain', name: '' }), { 'tools.jira.credential.name': 'required' });
  for (const [store, code] of [['', 'store'], ['a file', 'store'], ['constructor', 'store']]) assert.equal(said({ store, name: 'jira-token' })['tools.jira.credential.store'], code, store);
  assert.deepEqual(STORES, ['keychain', 'env', 'op', 'vault', 'aws-sm', 'azure-kv', 'gcp-sm']);
});

// Built from parts: the credential scan in CI reads every tracked file, this one included.
const join = (...parts) => parts.join('');
const MIX = 'a8Kd03LmQz7Vb2Xn5Rt9Yw1P';
const SECRETS = {
  GitHub: join('gh', 'p_', MIX, MIX), 'GitHub, fine-grained': join('github_', 'pat_', MIX), Slack: join('xo', 'xb-', '1234567890-abcdef'), 'Slack app': join('xa', 'pp-1-', MIX), 'AWS key id': join('AK', 'IA', 'ABCDEFGHIJKLMNOP'),
  'AWS secret key': join('wJalrXUtnF', 'EMI/K7MDENG/bPxRfi', 'CYz9Qa3Lp0Ks8D'), Anthropic: join('sk-', 'ant-', 'x'.repeat(24)), Atlassian: join('ATA', 'TT3', 'x'.repeat(30)), 'private key': join('-----BEGIN ', 'PRIVATE KEY-----'),
  'signed token': join('eyJ', 'hbGciOiJI.eyJ', 'zdWIiOiIx.c2lnbmF0dXJl'), Stripe: join('sk_', 'live_', MIX), Google: join('AI', 'za', MIX, 'abcdefghijk'), npm: join('np', 'm_', MIX, 'abcdefgh'), 'GitLab deploy': join('gl', 'dt-', MIX),
  Vault: join('hv', 's.', MIX), header: join('Authorization: Bea', 'rer ', MIX), 'Slack webhook': join('https://hooks.', 'slack.com/services/T0AAAAAAA/B0BBBBBBB/', MIX), 'Teams webhook': join('https://acme.', 'webhook.office.com/webhookb2/', MIX),
  'Discord webhook': join('https://discord.com/api/', 'webhooks/123/', MIX), 'address with a token': join('https://acme.example/?access_', 'token=abc'), 'signed address': join('https://acme.blob.core.windows.net/c/f?si', 'g=abc'), 'address with a user': 'https://me:pw@acme.example',
  'random letters and digits': MIX, 'random, lower case': MIX.toLowerCase(), identifier: '1b4e28ba-2fa1-41d2-883f-0016d3cca427',
};
const NAMES = ['tools.jira', 'tools.slack', 'tools.teams', 'tools.repository', 'environments.0', 'environments.1', 'environments.2'].map((at) => `${at}.credential.name`);
const TEXTS = ['tenant.name', 'tenant.id', 'tools.jira.site', 'tools.jira.project', 'tools.slack.channel', 'tools.teams.channel', 'tools.repository.url', 'environments.0.name', 'environments.0.url', 'environments.1.url', 'environments.2.url', 'approvers.0.name', 'approvers.0.contact'];
const typed = (field, text, store = 'keychain') => {
  const c = NAMES.includes(field) ? replaceAt(good(), field.replace(/name$/, 'store'), store) : good();
  return validateConfig(replaceAt(c, field, text));
};

test('no real credential fits in any field, in any place a credential can be kept', () => {
  for (const [what, secret] of Object.entries(SECRETS)) {
    for (const field of TEXTS) assert.notEqual(codes(typed(field, secret))[field], undefined, `${what} in ${field}`);
    for (const field of NAMES) for (const store of STORES) for (const text of [secret, `${store}:${secret}`]) assert.notEqual(codes(typed(field, text, store))[field], undefined, `${what} as ${store} in ${field}`);
  }
});

test('the form of a name alone refuses what the detector does not know', () => {
  for (const secret of ['hunter2', 'Summer2024!', 'P@ss-word1', 'k3j9-x2m4-q7p1', 'correct horse battery', 'abc:def', 'tr0ub4dor-3']) {
    assert.equal(looksLikeSecret(secret), false, `${secret} is not known`);
    for (const store of STORES) assert.notEqual(codes(typed(NAMES[0], secret, store))[NAMES[0]], undefined, `${secret} in ${store}`);
  }
});

test('the detector alone knows every shape in the table that is not an address', () => {
  for (const [what, secret] of Object.entries(SECRETS)) if (!secret.startsWith('https:')) assert.equal(looksLikeSecret(secret), true, what);
  for (const plain of ['Bianca Neri', 'jira-token', 'Team vault/Jira/token', '#pay-delivery', 'https://github.com/acme/payments', 'C0123ABCDEF', 'production2024backup']) assert.equal(looksLikeSecret(plain), false, plain);
});

test('an address is only an address, and a channel is never one', () => {
  assert.deepEqual(['https://a.example/?x=1', 'https://a.example/#x', 'https://a.example/?'].map((u) => codes(typed('tools.jira.site', u))['tools.jira.site']), Array(3).fill('address-only'));
  assert.equal(codes(typed('tools.slack.channel', 'https://acme.slack.com/archives/C0123ABCD'))['tools.slack.channel'], 'channel-address');
  for (const name of ['pay-delivery', '#pagamenti-è', 'C0123ABCDEF']) assert.deepEqual(typed('tools.slack.channel', name).errors, [], name);
  assert.deepEqual(typed('tools.teams.channel', 'Release Payments').errors, []);
});

test('an error never repeats the value that was typed', () => {
  for (const secret of Object.values(SECRETS)) for (const field of [...TEXTS, ...NAMES]) assert.ok(!JSON.stringify(typed(field, secret)).includes(secret), field);
});

test('a very long text is refused before anybody reads it', () => {
  const started = performance.now();
  const { errors } = validateConfig({ tenant: { name: 'eyJabcdef.'.repeat(6_300), id: 'a' } });
  assert.deepEqual(errors.find(({ field }) => field === 'tenant.name'), { field: 'tenant.name', code: 'long' });
  assert.ok(performance.now() - started < 100);
});
