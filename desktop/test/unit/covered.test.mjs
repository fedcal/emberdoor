/** A credential that is in the file of a project is hidden before anything reaches the window: every value here is invented. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { replaceAt } from '../../src/core/at.mjs';
import { addressIn, readDelivery } from '../../src/core/delivery-file.mjs';
import { openForm } from '../../src/core/delivery-form.mjs';
import { reviewOf } from '../../src/core/delivery-review.mjs';
import { createDemoCycle } from '../../src/core/demo-cycle.mjs';
import { createCommands } from '../../src/main/commands.mjs';
import { PARTS } from '../../src/parts/index.mjs';
import { testHost } from '../host.mjs';

const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const HAND = read('../delivery.hand.jsonc');
const STRICT = read('../delivery.fixture.json');
const WORD = 'hunter2-Hunter2';
/** Built here, so that no file holds one. */
const TOKEN = `gh${'p'}_${'a1B2c3D4e5F6g7H8i9J0'}${'k1L2'}`;
const LIVE = 'https://pay.example.com';
const edit = (draft, changes) => Object.entries(changes).reduce((next, [name, value]) => replaceAt(next, name, value), draft);
const codes = ({ errors }) => errors.map(({ field, code }) => `${field}: ${code}`);
const inFile = (change) => { const file = JSON.parse(STRICT); change(file); return JSON.stringify(file, null, 2); };
/** With `hold`, what follows is near the first change, and so in the lines that are shown. */
const shownWith = (text, changes = { tenant: 'cards' }) => reviewOf(text, edit(openForm(text).draft, changes));

const ADDRESSES = {
  [`https://me:${WORD}@pay.example.com/app`]: LIVE, [`https://${WORD}@pay.example.com/`]: LIVE,
  [`${LIVE}/?access_token=${WORD}`]: LIVE, [`${LIVE}/app?k=${WORD}`]: LIVE, [`${LIVE}/app#${WORD}`]: LIVE, [`${LIVE}/hooks/webhook/${WORD}`]: LIVE, [`${LIVE}/${TOKEN}/x`]: LIVE,
  [`https://me:a/${WORD}@pay.example.com/`]: '•••', [`me:${WORD}@pay.example.com`]: '•••', [`pay.example.com/?k=${WORD}`]: '•••',
};

test('an address that says more than where it goes gives only its site, and does not open', () => {
  for (const [url, site] of Object.entries(ADDRESSES)) {
    const facts = readDelivery(inFile((file) => { file.environments[0].url = url; }));
    const { id, url: shown, covered, opens } = facts.environments.find((one) => one.covered);
    assert.deepEqual([shown, covered, opens, addressIn(facts, `environment.${id}`)], [site, true, false, null], url);
    assert.doesNotMatch(JSON.stringify(facts), /hunter2/i, url);
  }
  assert.deepEqual(readDelivery(STRICT).environments.map(({ covered }) => covered), [false, false, false], 'an ordinary one is whole');
});

test('an address whose path is itself the credential, such as an invitation, gives only its site', () => {
  for (const secret of ['a8F3k2L9s0Q1w2E3r4T5', '3f2504e0-4f89-41d3-9a0c-0305e82c3301']) {
    const text = inFile((file) => { file.environments[0].url = `${LIVE}/invite/${secret}`; });
    const facts = readDelivery(text);
    assert.ok(facts.environments.some(({ url, covered, opens }) => url === LIVE && covered && !opens), secret);
    assert.ok(!JSON.stringify([facts, openForm(text)]).includes(secret), secret);
  }
  const usual = `${LIVE}/teams/room-booking/2026/release-notes`;
  assert.ok(readDelivery(inFile((file) => { file.environments[0].url = usual; })).environments.some(({ url, opens }) => url === usual && opens));
});

test('a label that says a password is shown nowhere, and none can be typed', () => {
  for (const label of ['password: zebra-Zebra9', 'pwd=zebra-Zebra9', 'token : zebra-Zebra9']) {
    const text = inFile((file) => { file.environments[0].label = label; file.environments[1].forgeEnvironment = label; });
    const facts = readDelivery(text);
    assert.doesNotMatch(JSON.stringify([facts, openForm(text)]), /zebra/i, label);
    assert.equal(facts.environments.filter(({ remoteName }) => remoteName === null).length, 1, 'nor is the platform asked about it');
    assert.ok(codes(reviewOf(STRICT, edit(openForm(STRICT).draft, { 'environments.0.label': label }))).includes('environments.0.label: secret'), label);
  }
  for (const label of ['Collaudo clienti', 'Live: Europe', 'Pre-production (EU)']) {
    assert.ok(readDelivery(inFile((file) => { file.environments[0].label = label; })).environments.some(({ name }) => name === label), label);
  }
});

test('no other text of the file brings a credential to the page of the project', () => {
  for (const field of ['label', 'role', 'approval']) assert.ok(!JSON.stringify(readDelivery(inFile((file) => { file.environments[0][field] = TOKEN; }))).includes(TOKEN), field);
  assert.ok(!JSON.stringify(readDelivery(inFile((file) => { file.tenant = TOKEN; }))).includes(TOKEN));
  assert.ok(!JSON.stringify(readDelivery(inFile((file) => { file.forge.repository = `acme/${TOKEN}`; }))).includes(TOKEN));
  const id = `glpat-${'x7y8z9a1b2c3d4e5f6g7'}`;
  assert.ok(!JSON.stringify(readDelivery(inFile((file) => { file.environments[0].id = id; }))).includes(id));
});

test('a password where the name of a variable belongs is not shown in the field, nor when it is taken out', () => {
  for (const value of [WORD, 'correct horse battery staple', 'kJhGfDsAqWeRtYuIoPzXcVbNmLkJhGfDsAqWeRtY', 'hunter2']) {
    const text = HAND.replace('JIRA_READ_TOKEN', value);
    const opened = openForm(text);
    assert.deepEqual([opened.draft.tracker.credentials.token, codes(opened)], ['', ['tracker.credentials.token: covered']], value);
    for (const typed of ['', 'JIRA_NEW_TOKEN']) {
      const { errors, next, review } = shownWith(text, { 'tracker.credentials.token': typed, 'tracker.project': 'PAID' });
      assert.deepEqual(errors, []);
      assert.ok(!next.includes(value) && !JSON.stringify([opened, review]).includes(value), `${value}, then ${typed || 'nothing'}`);
      assert.deepEqual(review.lost, [{ kind: 'secret', name: 'tracker.credentials.token' }]);
    }
  }
  assert.equal(openForm(HAND).draft.tracker.credentials.token, 'JIRA_READ_TOKEN', 'the name of a variable is no secret');
});

test('an address with a password is not shown in the form either, whatever field it is in', () => {
  for (const url of Object.keys(ADDRESSES)) {
    const opened = openForm(HAND.replace(LIVE, url));
    assert.equal(opened.draft.environments[1].url, '', url);
    assert.equal(opened.errors.length, 1, url);
    assert.doesNotMatch(JSON.stringify([opened, shownWith(HAND.replace(LIVE, url), { 'environments.1.url': LIVE })]), /hunter2/i, url);
  }
  const clone = HAND.replace('example/payments', `https://me:a/${WORD}@github.com/example/payments`);
  assert.doesNotMatch(JSON.stringify([openForm(clone), shownWith(clone, { 'forge.repository': 'example/payments' })]), /hunter2/i);
});

test('the difference covers a credential however it is written, and where no field shows it', () => {
  const escaped = `\\u00${TOKEN.charCodeAt(0).toString(16)}${TOKEN.slice(1)}`;
  const written = HAND.replace('FORGE_TOKEN', escaped);
  assert.ok(!JSON.stringify(shownWith(written, { 'forge.credentials.token': 'FORGE_TOKEN' })).includes(TOKEN.slice(1)));
  const beside = (piece) => HAND.replace('"x-owner": "platform team",', piece);
  for (const piece of [`"dbPassword": "${WORD}",`, `"secrets": { "db": ["${WORD}"] },`, `"apiKey": "${WORD}",`, `"x": "https://me:a/${WORD}@db.example/",`, `// password=${WORD}`, `/* db\n   password: ${WORD} */`]) {
    const { errors, review, next } = shownWith(beside(piece));
    assert.deepEqual(errors, [], piece);
    assert.doesNotMatch(JSON.stringify(review), /hunter2/i, piece);
    assert.ok(next.includes(WORD), 'what the form does not show stays in the file as it is');
    assert.deepEqual([review.added, review.removed], [1, 1], 'and no line is lost by covering it');
    const without = reviewOf(beside(piece), { ...openForm(beside(piece)).draft, dropComments: true });
    assert.doesNotMatch(JSON.stringify(without.review), /hunter2/i, piece);
  }
  assert.ok(JSON.stringify(shownWith(HAND).review).includes('platform team'), 'an ordinary value is shown');
});

test('what the computer answers to the window has none of it', async () => {
  const folder = '/work/payments';
  const text = inFile((file) => { file.environments[0].url = `https://me:${WORD}@pay.example.com`; file.forge.credentials = { token: WORD }; });
  const writer = { read: async () => ({ text, problem: null, folder: 'state', other: null }), write: async () => 'written' };
  const delivery = { read: async () => ({ ...readDelivery(text), folder: 'state', other: null }) };
  const commands = await createCommands(PARTS, testHost({ cycle: { read: createDemoCycle().read }, delivery, writer, chooseFolder: async () => folder }));
  await commands['project.choose']();
  const form = await commands['config.open']({ project: folder });
  const review = await commands['config.review']({ project: folder, draft: edit(form.draft, { tenant: 'cards', 'environments.2.url': '' }) });
  assert.equal(review.outcome, 'shown');
  assert.doesNotMatch(JSON.stringify([form, review, await commands['delivery.read']()]), /hunter2/i);
});

test('what the platform is asked about never holds a credential', () => {
  const asked = readDelivery(inFile((file) => { file.forge.repository = `acme/${TOKEN}`; file.environments[0].forgeEnvironment = `live ${TOKEN}`; file.environments[1].forgeEnvironment = 'password=hunter2'; }));
  assert.equal(asked.repository, null);
  assert.equal(asked.environments.filter(({ remoteName }) => remoteName === null).length, 2);
  assert.ok(!JSON.stringify(asked).includes(TOKEN));
});
