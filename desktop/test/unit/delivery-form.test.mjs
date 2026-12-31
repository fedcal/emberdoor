/** The form on `.emberdoor/delivery.json`: what it opens, what it refuses, and what it would write. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FORM, emptyItem } from '../../src/core/delivery-fields.mjs';
import { addItem, moveItem, openForm, removeItem, writtenFor } from '../../src/core/delivery-form.mjs';
import { reviewOf } from '../../src/core/delivery-review.mjs';
import { withoutComments } from '../../src/core/json-text.mjs';
import { changesIn } from '../../src/core/line-changes.mjs';
import { replaceAt, valueAt } from '../../src/core/at.mjs';

const at = (name) => new URL(name, import.meta.url);
/** As a team writes it by hand: comments, a key that nobody knows, numbers as they like, items on one line. */
const HAND = readFileSync(at('../delivery.hand.jsonc'), 'utf8');
const STRICT = readFileSync(at('../delivery.fixture.json'), 'utf8');
/** Built here, so that no file holds one. */
const TOKEN = `gh${'p'}_${'a1B2c3D4e5F6g7H8i9J0'}${'k1L2'}`;

const edit = (draft, changes) => Object.entries(changes).reduce((next, [name, value]) => replaceAt(next, name, value), draft);
const codes = ({ errors }) => errors.map(({ field, code }) => `${field}: ${code}`);
const changed = (text, changes) => reviewOf(text, edit(openForm(text).draft, changes));
/** Every field with a value in HAND, `[name, field]`. Only its second environment has approvers. */
const NAMES = FORM.flatMap(({ id, list, fields, lists = [] }) => [
  ...fields.map((field) => [list ? `${id}.0.${field.id}` : field.id, field]),
  ...lists.flatMap((inner) => inner.fields.map((field) => [`${id}.1.${inner.id}.0.${field.id}`, field])),
]);

test('a file written by hand opens, and says what it has that the form does not show', () => {
  const { state, draft, comments, strict, kept, errors, problem } = openForm(HAND);
  assert.deepEqual([state, comments, strict, errors, problem], ['found', 4, false, [], null]);
  assert.deepEqual([draft.tenant, draft.forge.repository, draft.tracker.credentials.token, draft.limits.modelUsdPerRun, draft.limits.confirmPaidCi], ['payments', 'example/payments', 'JIRA_READ_TOKEN', '5', 'yes']);
  assert.deepEqual(draft.environments.map(({ id, role, from }) => [id, role, from]), [['dev', 'development', 1], ['live', 'production', 0]], 'in the order of the versions, not of the file');
  assert.deepEqual(kept, ['x-owner', 'tracker.stateMap', 'components.api.results', 'environments.dev.x-note', 'environments.live.commands']);
});

test('opened and not touched, nothing would be written', () => {
  for (const text of [HAND, STRICT, HAND.replaceAll('\n', '\r\n'), `\uFEFF${STRICT}`]) {
    const { errors, next, review } = reviewOf(text, openForm(text).draft);
    assert.deepEqual([errors, next === text, review], [[], true, null]);
  }
});

test('one change is one line, and everything else stays as it was typed', () => {
  const { next, review } = changed(HAND, { 'tracker.project': 'CARD' });
  assert.equal(next, HAND.replace('"PAY"', '"CARD"'));
  assert.deepEqual([review.added, review.removed, review.lost, review.creates], [1, 1, [], false]);
  const [removed, added] = ['removed', 'added'].map((kind) => review.lines.find((line) => line.kind === kind));
  assert.match(removed.text, /"PAY"/);
  assert.match(added.text, /"CARD"/);
  assert.equal(removed.line, HAND.split('\n').findIndex((line) => line.includes('"PAY"')) + 1);
});

test('every field of the form can be changed, and the file then says what the form says', () => {
  const VALUES = { slug: 'new-one', variable: 'NEW_TOKEN', site: 'https://new.example', url: 'https://new.example/app', repository: 'new/one', branch: 'release/1', project: 'NEW', text: 'New name', channel: '#new', environment: 'new env', path: 'new/place', artifact: 'registry.example/new', account: '712020:0a1b2c3d-1111-2222-3333-444455556666', amount: '7.5', 'yes-no': 'no' };
  const { draft } = openForm(HAND);
  assert.ok(NAMES.length >= 25);
  for (const [name, { kind, choices }] of NAMES) {
    const value = choices ? choices.find((choice) => choice !== valueAt(draft, name) && choice !== 'production') : VALUES[kind];
    const { errors, next } = changed(HAND, { [name]: value });
    assert.deepEqual(errors, [], name);
    assert.equal(valueAt(openForm(next).draft, name), value, name);
    assert.equal(openForm(next).comments, 4, name);
  }
});

test('an emptied field goes away with its key, and an emptied group goes away whole and says so', () => {
  const { next } = changed(HAND, { 'forge.credentials.token': '' });
  assert.doesNotMatch(next, /FORGE_TOKEN|"credentials": \{\s*\}/);
  const empty = { 'tracker.provider': '', 'tracker.site': '', 'tracker.project': '', 'tracker.credentials.user': '', 'tracker.credentials.token': '' };
  const whole = changed(HAND, empty);
  assert.doesNotMatch(whole.next, /tracker|stateMap/);
  assert.deepEqual(whole.review.lost, [{ kind: 'field', name: 'tracker.stateMap' }, { kind: 'comment', name: '// read only' }]);
  assert.deepEqual(codes(changed(HAND, { ...empty, 'tracker.project': 'PAY' })), ['tracker.provider: required']);
});

test('an environment can be added, moved and removed, and what goes with it is named before it is written', () => {
  const { draft } = openForm(HAND);
  const more = { ...draft, environments: [...draft.environments, { ...emptyItem('environments'), id: 'eu', role: 'acceptance' }] };
  const added = reviewOf(HAND, more);
  assert.match(added.next, /\n    \{ "schema": "environment\.v1", "id": "eu", "role": "acceptance", "order": 3 \}\n/);
  const moved = reviewOf(added.next, moveItem(openForm(added.next).draft, 'environments', 2));
  assert.deepEqual(openForm(moved.next).draft.environments.map(({ id }) => id), ['dev', 'eu', 'live']);
  assert.deepEqual(openForm(moved.next).kept, openForm(HAND).kept, 'nothing of the others is lost when they move');
  const removed = reviewOf(HAND, { ...draft, environments: draft.environments.slice(0, 1) });
  assert.deepEqual(removed.review.lost, [{ kind: 'field', name: 'environments.live.commands' }]);
  assert.match(removed.next, /paged at night/, 'a comment beside it stays');
  assert.deepEqual(openForm(removed.next).draft.environments.map(({ id }) => id), ['dev']);
});

test('only a list with an order of its own can be moved, and never past its ends', () => {
  const { draft } = openForm(HAND);
  const two = replaceAt(draft, 'components', [draft.components[0], { ...draft.components[0], id: 'second' }]);
  assert.equal(moveItem(two, 'components', 1), two, 'the place of a component means nothing, and is not written');
  for (const index of [0, -1, 2]) assert.equal(moveItem(two, 'environments', index), two, String(index));
  assert.notEqual(moveItem(two, 'environments', 1), two);
});

test('a project with no file starts empty, with nothing invented, and gets a whole one', () => {
  const { state, draft, errors } = openForm(null);
  assert.equal(state, 'absent');
  const texts = (value) => (typeof value === 'string' ? [value] : Object.values(value ?? {}).flatMap(texts));
  assert.deepEqual(new Set(texts(draft)), new Set(['']));
  assert.deepEqual(errors, [], 'a new form does not begin with reproaches');
  assert.deepEqual(codes(reviewOf(null, draft)), ['tenant: required', 'components: at-least-one']);
  const filled = { ...draft, tenant: 'pay', components: [{ ...emptyItem('components'), id: 'app', path: '.', stack: 'node' }], environments: [{ ...emptyItem('environments'), id: 'live', role: 'production', url: 'https://pay.example', approval: 'platform' }] };
  const { next, review } = reviewOf(null, filled);
  assert.deepEqual(JSON.parse(next), { schema: 'tenant.v1', tenant: 'pay', components: [{ id: 'app', path: '.', stack: 'node' }], environments: [{ schema: 'environment.v1', id: 'live', role: 'production', order: 1, url: 'https://pay.example', approval: 'platform' }], extra: { draft: 'A draft written by the Emberdoor app. The format of this file can still change.' } });
  assert.deepEqual([review.creates, review.removed, review.lines.every(({ kind }) => kind === 'added'), next.endsWith('}\n')], [true, 0, true, true]);
  assert.deepEqual(JSON.parse(reviewOf(null, { ...filled, environments: [] }).next).environments, [], 'the format wants the list, also with nothing in it');
});

test('what is inside an item is changed there, and goes where the item goes', () => {
  const { draft } = openForm(HAND);
  const APPROVERS = '"approvers": [{ "provider": "github", "accountId": "1002" }], ';
  assert.equal(reviewOf(HAND, removeItem(draft, 'environments.1.approvers', 0)).next, HAND.replace(APPROVERS, ''), 'a list with nothing left goes away with its name');
  const two = edit(addItem(draft, 'environments.1.approvers'), { 'environments.1.approvers.1.provider': 'gitlab', 'environments.1.approvers.1.accountId': '7' });
  const added = reviewOf(HAND, two);
  assert.deepEqual([added.next, added.places], [HAND.replace('"1002" }]', '"1002" }, { "provider": "gitlab", "accountId": "7" }]'), ['environments.live.approvers.7']]);
  const first = reviewOf(HAND, edit(addItem(draft, 'environments.0.approvers'), { 'environments.0.approvers.0.provider': 'jira', 'environments.0.approvers.0.accountId': '9' }));
  assert.deepEqual(openForm(first.next).draft.environments.map(({ approvers }) => approvers.map(({ accountId }) => accountId)), [['9'], ['1002']]);
  const moved = openForm(reviewOf(HAND, moveItem(two, 'environments', 1)).next).draft.environments;
  assert.deepEqual(moved.map(({ id, approvers }) => [id, approvers.length]), [['live', 2], ['dev', 0]]);
  const NOTED = HAND.replace('"accountId": "1002" }', '"accountId": "1002", "note": "in the office" }');
  assert.ok(openForm(NOTED).kept.includes('environments.live.approvers.1002.note'));
  assert.deepEqual(reviewOf(NOTED, removeItem(openForm(NOTED).draft, 'environments.1.approvers', 0)).review.lost, [{ kind: 'field', name: 'environments.live.approvers.1002.note' }]);
  assert.deepEqual(reviewOf(NOTED, removeItem(openForm(NOTED).draft, 'environments', 1)).review.lost.map(({ name }) => name), ['environments.live.commands', 'environments.live.approvers.1002.note']);
  const none = reviewOf(HAND, { ...draft, environments: [] });
  assert.deepEqual([JSON.parse(withoutComments(none.next).text).environments, none.review.lost.filter(({ kind }) => kind === 'field').length], [[], 2]);
});

test('what a build makes is said whole or not at all, and only an image needs its registry', () => {
  const [kind, name] = ['components.0.artifact.kind', 'components.0.artifact.name'];
  assert.deepEqual(codes(changed(HAND, { [name]: '' })), [`${name}: required`]);
  assert.deepEqual(codes(changed(HAND, { [kind]: '' })), [`${kind}: required`]);
  assert.doesNotMatch(changed(HAND, { [kind]: '', [name]: '' }).next, /artifact/);
  for (const wrong of ['My App', 'pay-api', 'ghcr.io/example/Pay', 'ghcr.io/example/pay:1.0']) assert.deepEqual(codes(changed(HAND, { [name]: wrong })), [`${name}: container`], wrong);
  assert.deepEqual(codes(changed(HAND, { [kind]: 'package', [name]: '@example/Pay' })), []);
});

test('a platform of an approver that this version does not know stays, and cannot be typed', () => {
  const other = HAND.replace('"provider": "github", "accountId"', '"provider": "bitbucket", "accountId"');
  assert.deepEqual([openForm(other).errors, openForm(other).draft.environments[1].approvers[0].provider], [[], 'bitbucket']);
  assert.equal(changed(other, { tenant: 'cards' }).next, other.replace('"payments"', '"cards"'));
  assert.deepEqual(codes(changed(HAND, { 'environments.1.approvers.0.provider': 'bitbucket' })), ['environments.1.approvers.0.provider: choice']);
  assert.deepEqual(codes(openForm(HAND.replace('"provider": "slack"', '"provider": "irc"'))), ['chat.0.provider: choice'], 'of the messages the command line knows them all');
});

test('a value shaped like a secret is refused in every field, and is never repeated', () => {
  const secrets = [TOKEN, `glpat-${'x7Y8z9A1b2C3d4E5f6G7'}`, `xoxb-${'1234567890'}-abcdefghij`, `AKIA${'IOSFODNN7ABCDEFG'}`, 'https://maria:hunter2@example.com', `-----BEGIN ${'PRIVATE'} KEY-----`];
  for (const [name] of NAMES) for (const secret of secrets) {
    const refused = changed(HAND, { [name]: secret });
    assert.ok(refused.errors.some((error) => error.field === name), `${name}: ${secret.slice(0, 6)}`);
    assert.equal(refused.next, undefined);
    assert.ok(!JSON.stringify(refused).includes(secret), name);
  }
  for (const value of ['hunter2', 'SECRETPASSWORD', 'ABCD1234EFGH']) assert.deepEqual(codes(changed(HAND, { 'forge.credentials.token': value })), ['forge.credentials.token: variable'], 'a password is not the name of a variable');
});

test('a secret that is in the file already is not shown, not even in the difference', () => {
  const inField = HAND.replace('FORGE_TOKEN', TOKEN);
  const opened = openForm(inField);
  assert.deepEqual([opened.draft.forge.credentials.token, codes(opened)], ['', ['forge.credentials.token: secret']]);
  assert.ok(!JSON.stringify(opened).includes(TOKEN));
  const { review, next } = changed(inField, { 'forge.credentials.token': 'FORGE_TOKEN' });
  assert.ok(!next.includes(TOKEN) && !JSON.stringify(review).includes(TOKEN));
  assert.deepEqual(review.lost, [{ kind: 'secret', name: 'forge.credentials.token' }]);
  for (const hidden of [HAND.replace('"deploy.sh"', `"${TOKEN}"`), HAND.replace('// paged at night', `// ${TOKEN}`), HAND.replace('"x-owner"', `"${TOKEN}"`)]) {
    const refused = changed(hidden, { tenant: 'cards' });
    assert.deepEqual(refused.errors.map(({ code }) => code), ['hidden-secret'],'where the form cannot take it out, nothing is written');
    assert.ok(!JSON.stringify([refused, openForm(hidden)]).includes(TOKEN));
  }
});

test('what is wrong or missing is said by field', () => {
  const { draft } = openForm(HAND);
  for (const [changes, expected] of [
    [{ tenant: 'My Tenant' }, 'tenant: slug'], [{ tenant: '' }, 'tenant: required'], [{ 'forge.provider': 'sourceforge' }, 'forge.provider: choice'],
    [{ 'tracker.site': 'http://a.example' }, 'tracker.site: site'], [{ 'environments.0.url': 'https://a.example/?token=1' }, 'environments.0.url: secret'], [{ 'environments.0.url': 'a.example' }, 'environments.0.url: address'],
    [{ 'environments.0.id': 'live' }, 'environments.1.id: duplicate'], [{ 'environments.0.role': 'production' }, 'environments.1.role: one-production'], [{ 'environments.0.role': '' }, 'environments.0.role: required'],
    [{ 'components.0.path': '../secret' }, 'components.0.path: path'], [{ 'components.0.stack': 'custom' }, 'components.0.stack: custom'], [{ 'limits.modelUsdPerRun': '-1' }, 'limits.modelUsdPerRun: amount'], [{ 'limits.modelUsdPerRun': '0' }, 'limits.modelUsdPerRun: amount'], [{ 'limits.modelUsdPerRun': '10001' }, 'limits.modelUsdPerRun: amount'],[{ 'limits.modelUsdPerRun': '5,5' }, 'limits.modelUsdPerRun: amount'],
    [{ 'chat.0.channel': 'pay\u202Eyap' }, 'chat.0.channel: characters'], [{ 'chat.0.channel': 'x'.repeat(101) }, 'chat.0.channel: long'], [{ 'chat.0.channel': 7 }, 'chat.0.channel: type'], [{ 'chat.0.provider': '' }, 'chat.0.provider: required'],
    [{ 'environments.1.approvers.0.accountId': 'maria@example.com' }, 'environments.1.approvers.0.accountId: account'], [{ 'environments.1.approvers': 'x' }, 'environments.1.approvers: type'], [{ 'environments.0.approvers': [{ provider: 'github', accountId: '1', from: 0 }] }, 'environments.0.approvers: type'], [{ 'environments.0.forgeEnvironment': '..' }, 'environments.0.forgeEnvironment: environment'],
  ]) assert.deepEqual(codes(reviewOf(HAND, edit(draft, changes))), [expected], JSON.stringify(changes).slice(0, 80));
  const many = { ...draft, environments: Array.from({ length: 51 }, (_, i) => ({ ...emptyItem('environments'), id: `e${i}`, role: 'other' })) };
  assert.deepEqual(codes(reviewOf(HAND, many)), ['environments: many']);
  for (const odd of [{ ...draft, environments: [{ ...draft.environments[0], from: 9 }] }, { ...draft, environments: [draft.environments[0], { ...draft.environments[0], id: 'two' }] }, { ...draft, components: 'x' }, null, 'x', {}]) assert.ok(reviewOf(HAND, odd).errors.length > 0, 'whatever the window sends');
});

test('a file that the form cannot take whole is not opened in part', () => {
  for (const [text, state, code, line, field] of [
    ['{', 'unreadable', 'syntax', 1, null], ['', 'unreadable', 'syntax', 1, null], [HAND.replace('"tenant": "payments"', '"tenant": "a",\n  "tenant": "b"'), 'unreadable', 'twice', 5, null],
    ['[]', 'unreadable', 'shape', 1, ''], [STRICT.replace('"room-booking"', '5'), 'unreadable', 'shape', 3, 'tenant'], [STRICT.replace('"order": 3', '"order": "3"'), 'unreadable', 'shape', 7, 'environments.0.order'],
    ['{"schema":"other.v1"}', 'unreadable', 'schema', 1, 'schema'], ['{"environments":[1]}', 'unreadable', 'shape', 1, 'environments.0'], ['{"chat":{}}', 'unreadable', 'shape', 1, 'chat'],
    ['{"components":[{"artifact":"x"}]}', 'unreadable', 'shape', 1, 'components.0.artifact'], ['{"environments":[{"approvers":{}}]}', 'unreadable', 'shape', 1, 'environments.0.approvers'], ['{"environments":[{"approvers":[{"accountId":1}]}]}', 'unreadable', 'shape', 1, 'environments.0.approvers.0.accountId'],
  ]) {
    const opened = openForm(text);
    assert.deepEqual([opened.state, opened.problem, opened.draft], [state, { code, line, field }, null], text.slice(0, 40));
    assert.throws(() => reviewOf(text, openForm(null).draft), /not open/, 'and nothing can be written over it');
  }
  assert.deepEqual([openForm(STRICT.replace('tenant.v1', 'tenant.v2')).state, openForm(STRICT.replace('tenant.v1', 'tenant.v2')).draft], ['by-command', null], 'read elsewhere, never written from the form');
  for (const text of [STRICT.replace('tenant.v1', 'tenant.v3'), STRICT.replace('environment.v1', 'environment.v3')]) assert.deepEqual([openForm(text).state, openForm(text).draft], ['newer', null]);
});

test('comments stay unless a person asks, and then each is named', () => {
  const { draft } = openForm(HAND);
  const { next, review } = reviewOf(HAND, { ...draft, dropComments: true });
  assert.equal(JSON.parse(next).tenant, 'payments', 'the readers of the command line can read it now');
  assert.deepEqual(review.lost.map(({ kind }) => kind), ['comment', 'comment', 'comment', 'comment']);
  assert.match(review.lost[0].name, /Payments/);
});

test('what a platform needs and the file does not have is said, and only for the one the file names', () => {
  const { draft } = openForm(HAND);
  assert.deepEqual(writtenFor('github', draft).missing, ['forge.defaultBranch']);
  assert.deepEqual(writtenFor('jira', draft).written.map(({ field }) => field), ['tracker.site', 'tracker.project', 'tracker.credentials.user', 'tracker.credentials.token']);
  for (const guide of ['gitlab', 'linear', 'emberdoor']) assert.equal(writtenFor(guide, draft), null, guide);
  const second = edit(addItem(draft, 'chat'), { 'chat.1.provider': 'slack', 'chat.1.channel': '#ops' });
  assert.deepEqual([writtenFor('slack', second).written.map(({ field }) => field), writtenFor('slack', second).missing], [['chat.0.channel', 'chat.0.connectedBy', 'chat.1.channel'], ['chat.1.connectedBy']]);
  assert.deepEqual(writtenFor('slack', edit(draft, { 'forge.provider': 'slack' })).missing, [], 'a platform in the wrong place needs nothing there');
  assert.equal(writtenFor('github', null), null);
});

test('the difference shows a few lines around each change, and nothing that cannot be seen', () => {
  const before = Array.from({ length: 40 }, (_, i) => `line ${i + 1}`);
  const { lines, added, removed } = changesIn(before.join('\n'), before.with(9, 'ten\u202E').with(30, 'x').join('\n'));
  assert.deepEqual([added, removed], [2, 2]);
  assert.deepEqual(lines.filter(({ kind }) => kind === 'skipped').map(({ count }) => count), [6, 14, 6]);
  assert.equal(lines.find(({ kind }) => kind === 'added').text, 'ten\uFFFD');
  assert.deepEqual(changesIn('a\nb', 'a\nb').lines, []);
});

test('a limit written with more digits than a person may type is still a good one', () => {
  const exact = HAND.replace('5.00', '5.125');
  assert.deepEqual(openForm(exact).errors, []);
  assert.equal(changed(exact, { tenant: 'cards' }).next, exact.replace('"payments"', '"cards"'));
});

test('a file the app makes names itself a draft, and one that was there is not given that name', async () => {
  const { DRAFT_MARK, reviewOf } = await import('../../src/core/delivery-review.mjs');
  const { openForm } = await import('../../src/core/delivery-form.mjs');
  const empty = openForm(null).draft;
  const draft = { ...empty, tenant: 'acme', components: [{ ...empty.components?.[0], from: null, id: 'web', path: '.', stack: 'node' }] };
  const made = reviewOf(null, draft);
  if (made.next) assert.equal(JSON.parse(made.next).extra.draft, DRAFT_MARK);
  else assert.fail(JSON.stringify(made.errors));
  const there = '{\n  "schema": "tenant.v1",\n  "tenant": "acme",\n  "components": [{ "id": "web", "path": ".", "stack": "node" }],\n  "environments": []\n}\n';
  const changed = reviewOf(there, { ...openForm(there).draft, tenant: 'other' });
  assert.equal(JSON.parse(changed.next).extra, undefined);
});
