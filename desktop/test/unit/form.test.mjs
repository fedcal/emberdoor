/** The form from the window to the disk: the real commands and the real files, with the person's answer given. */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createDelivery } from '../../src/computer/delivery-file.mjs';
import { createDeliveryWriter } from '../../src/computer/delivery-writer.mjs';
import { FORM, wordsOf } from '../../src/core/delivery-fields.mjs';
import { DELIVERY_FILE } from '../../src/core/delivery-file.mjs';
import { createDemoCycle } from '../../src/core/demo-cycle.mjs';
import { createSession } from '../../src/core/session.mjs';
import { TEXTS, translator } from '../../src/locales/index.mjs';
import { answer, createCommands } from '../../src/main/commands.mjs';
import { createAskToWrite } from '../../src/main/confirm.mjs';
import { PARTS } from '../../src/parts/index.mjs';
import { testHost } from '../host.mjs';

const HAND = await readFile(new URL('../delivery.hand.jsonc', import.meta.url), 'utf8');
const TOKEN = `gh${'p'}_${'a1B2c3D4e5F6g7H8i9J0'}${'k1L2'}`;
const root = await mkdtemp(path.join(os.tmpdir(), 'form-'));
after(() => rm(root, { recursive: true, force: true }));

async function project(text) {
  const folder = await mkdtemp(path.join(root, 'project-'));
  const file = path.join(folder, DELIVERY_FILE);
  if (text !== null) { await mkdir(path.dirname(file)); await writeFile(file, text); }
  return { folder, file, text: () => readFile(file, 'utf8').catch(() => null), inside: async () => (await readdir(folder, { recursive: true })).sort() };
}

/** The window on a project of its own. `answers` are those of the person, one for each question. */
async function open(text, { answers = [], writer = createDeliveryWriter() } = {}) {
  const first = await project(text);
  const folders = [first.folder];
  const [asked, sent] = [[], []];
  const askToWrite = async (what) => { asked.push(what); const said = answers.shift(); return typeof said === 'function' ? said() : said === true; };
  const commands = await createCommands(PARTS, testHost({ cycle: { read: createDemoCycle().read }, delivery: createDelivery(), writer, askToWrite, chooseFolder: async () => folders.shift() }));
  const ask = async (name, input) => {
    const reply = await answer(commands[name], input === undefined ? undefined : structuredClone(input), () => {});
    sent.push(JSON.stringify(reply));
    return reply;
  };
  const session = createSession({ ask, parts: PARTS });
  await session.start();
  await session.chooseProject();
  const now = () => session.getState();
  return {
    ...first, session, asked, sent, ask, now, form: () => now().form, focus: () => now().focus?.id, said: () => now().status?.key,
    /** Another folder, chosen on the computer's side; the page has not heard of it. */
    chosen: async (folder) => { folders.push(folder); await commands['project.choose'](); },
  };
}

test('refusing leaves the file byte for byte, and the folder as it was', async () => {
  const s = await open(HAND, { answers: [false] });
  const before = await s.inside();
  s.session.setFormField('tenant', 'cards');
  assert.deepEqual([s.now().unsaved, s.form().unsaved], [true, true]);
  await s.session.reviewForm();
  assert.deepEqual([s.focus(), s.form().review.added, s.form().review.removed], ['config-review', 1, 1]);
  assert.deepEqual([await s.text(), s.asked.length], [HAND, 0], 'looking at the difference writes nothing and asks nothing');
  await s.session.writeForm();
  assert.deepEqual([s.asked.length, s.said(), await s.text(), await s.inside()], [1, 'form.cancelled', HAND, before]);
  assert.ok(s.form().review && s.now().unsaved, 'what was typed is still there, and can be written after all');
});

test('confirmed, the file has the change and nothing else, and the other pages read it again', async () => {
  const s = await open(HAND, { answers: [true] });
  const before = await s.inside();
  s.session.setFormField('tenant', 'cards');
  await s.session.reviewForm();
  await s.session.writeForm();
  assert.equal(await s.text(), HAND.replace('"payments"', '"cards"'));
  assert.deepEqual([s.said(), s.form().review, s.now().unsaved, s.form().unsaved, s.form().draft.tenant], ['form.written', null, false, false, 'cards']);
  assert.deepEqual(s.asked, [{ name: path.basename(s.folder), file: s.file, creates: false, added: 1, removed: 1, places: ['tenant'], lost: [] }]);
  assert.deepEqual(await s.inside(), before);
});

test('a project without the file gets one only when a person says so', async () => {
  const s = await open(null, { answers: [false, true] });
  assert.deepEqual([s.form().state, s.form().errors, s.now().unsaved], ['absent', [], false]);
  await s.session.reviewForm();
  assert.deepEqual([s.focus(), s.form().errors.map(({ field }) => field), s.form().review], ['config-errors', ['tenant', 'components', 'environments'], null]);
  s.session.setFormField('tenant', 'pay');
  s.session.addFormItem('components');
  assert.equal(s.focus(), 'components.0.id');
  for (const [name, value] of [['id', 'app'], ['path', '.'], ['stack', 'node']]) s.session.setFormField(`components.0.${name}`, value);
  s.session.addFormItem('environments');
  for (const [name, value] of [['id', 'live'], ['role', 'production']]) s.session.setFormField(`environments.0.${name}`, value);
  await s.session.reviewForm();
  await s.session.writeForm();
  assert.deepEqual(await s.inside(), [], 'not even its folder');
  await s.session.writeForm();
  assert.equal(JSON.parse(await s.text()).tenant, 'pay');
  assert.deepEqual([s.form().state, s.now().delivery.state, s.now().delivery.environments.length], ['found', 'found', 1]);
});

test('nothing is asked and nothing is written without a difference that was shown', async () => {
  const s = await open(HAND, { answers: [true, true, true] });
  const here = { project: s.folder };
  await s.session.reviewForm();
  assert.deepEqual([s.said(), s.form().review], ['form.nothing', null]);
  await s.session.writeForm();
  for (const input of [here, { ...here, id: null }, { ...here, id: 'made-up' }]) assert.equal((await s.ask('config.write', input)).error, 'not-reviewed');
  s.session.setFormField('tenant', 'cards');
  await s.session.reviewForm();
  const { id } = s.form().review;
  s.session.setFormField('tenant', 'other');
  assert.equal(s.form().review, null, 'the difference is not that of the form any more');
  await s.session.writeForm();
  assert.deepEqual([await s.text(), s.asked.length], [HAND, 0]);
  await s.session.reviewForm();
  const last = s.form().review.id;
  assert.equal((await s.ask('config.write', { ...here, id })).error, 'not-reviewed', 'only the last one counts');
  await s.session.writeForm();
  assert.equal((await s.ask('config.write', { ...here, id: last })).error, 'not-reviewed', 'and once');
  assert.equal(s.asked.length, 1);
});

test('a file that changed on the disk is never written over: before the difference, or while the question is there', async () => {
  const theirs = `${HAND}// theirs\n`;
  const early = await open(HAND);
  early.session.setFormField('tenant', 'cards');
  await writeFile(early.file, theirs);
  await early.session.reviewForm();
  assert.deepEqual([early.form().changed, early.form().review, early.said(), early.focus()], [true, null, 'form.changed', 'config-errors']);
  assert.equal(early.form().draft.tenant, 'cards', 'what was typed is there until the person reads it again');
  const late = await open(HAND, { answers: [async () => { await writeFile(late.file, theirs); return true; }] });
  late.session.setFormField('tenant', 'cards');
  await late.session.reviewForm();
  await late.session.writeForm();
  assert.deepEqual([late.form().changed, late.said(), await late.text()], [true, 'form.changed', theirs]);
  await late.session.loadForm();
  assert.deepEqual([late.form().changed, late.form().draft.tenant, late.form().comments, late.now().unsaved, late.focus()], [false, 'payments', 5, false, 'title']);
});

/** The same project text in both, so that only the folder can tell them apart. */
test('another project chosen at any moment: nothing is read, shown or written for the one on the page', async () => {
  const other = await project(HAND);
  const steps = async (s) => { s.session.setFormField('tenant', 'cards'); await s.session.reviewForm(); await s.session.writeForm(); };
  const before = await open(HAND, { answers: [true] });
  await before.chosen(other.folder);
  await steps(before);
  assert.deepEqual([before.said(), before.form().review, before.asked.length], ['error.other-project', null, 0], 'before the difference');
  const after = await open(HAND, { answers: [true] });
  after.session.setFormField('tenant', 'cards');
  await after.session.reviewForm();
  await after.chosen(other.folder);
  await after.session.writeForm();
  assert.deepEqual([after.said(), after.asked.length], ['error.other-project', 0], 'after the difference');
  const during = await open(HAND, { answers: [async () => { await during.chosen(other.folder); return true; }] });
  await steps(during);
  assert.deepEqual([during.said(), during.asked.length], ['error.other-project', 1], 'while the question was there');
  for (const { text } of [before, after, during, other]) assert.equal(await text(), HAND);
});

test('a difference made for one project is not written in another, even when the page names the other', async () => {
  const other = await project(HAND);
  const s = await open(HAND, { answers: [true, true] });
  s.session.setFormField('tenant', 'cards');
  await s.session.reviewForm();
  const { id } = s.form().review;
  await s.chosen(other.folder);
  assert.equal((await s.ask('config.write', { project: other.folder, id })).error, 'not-reviewed');
  assert.equal((await s.ask('config.review', { project: other.folder, draft: s.form().draft })).error, 'not-open', 'and what was read there is not what was read here');
  assert.deepEqual([await other.text(), await s.text(), s.asked.length], [HAND, HAND, 0]);
});

test('every command of the form refuses a request that does not say its project', async () => {
  const s = await open(HAND, { answers: [true, true, true] });
  for (const name of ['config.open', 'config.review', 'config.write']) for (const input of [undefined, null, {}, { project: null }, { project: '/etc' }, { project: `${s.folder}/` }]) {
    assert.equal((await s.ask(name, input)).error, 'other-project', `${name} ${JSON.stringify(input)}`);
  }
});

test('a disk that says no is said, and what was typed is still there', async () => {
  const writer = { ...createDeliveryWriter(), write: async () => { throw Object.assign(new Error('/secret/place'), { code: 'EACCES' }); } };
  const s = await open(HAND, { answers: [true], writer });
  s.session.setFormField('tenant', 'cards');
  await s.session.reviewForm();
  await s.session.writeForm();
  assert.deepEqual([s.said(), s.form().draft.tenant, s.now().unsaved], ['error.not-written', 'cards', true]);
  const unread = await open(HAND, { writer: { read: async () => { throw new Error('no'); } } });
  assert.deepEqual([unread.form().state, unread.form().draft], ['failed', null]);
});

test('no credential reaches the window, and none reaches the disk', async () => {
  const s = await open(HAND.replace('FORGE_TOKEN', TOKEN), { answers: [true] });
  assert.deepEqual(s.form().errors, [{ field: 'forge.credentials.token', code: 'secret' }]);
  s.session.setFormField('chat.channel', TOKEN);
  await s.session.reviewForm();
  assert.deepEqual(s.form().errors, [{ field: 'chat.channel', code: 'secret' }]);
  s.session.setFormField('chat.channel', '#pay');
  s.session.setFormField('forge.credentials.token', 'FORGE_TOKEN');
  await s.session.reviewForm();
  await s.session.writeForm();
  assert.deepEqual(s.asked[0].lost, [{ kind: 'secret', name: 'forge.credentials.token' }]);
  assert.ok(![...s.sent, JSON.stringify(s.asked), await s.text()].some((one) => one.includes(TOKEN)));
  assert.equal(await s.text(), HAND.replace('#pay-deploys', '#pay'));
});

test('the reader is moved to what comes next when an item is added, moved or removed', async () => {
  const s = await open(HAND);
  s.session.addFormItem('environments');
  assert.equal(s.focus(), 'environments.2.id');
  s.session.moveFormItem('environments', 2);
  assert.deepEqual([s.focus(), s.said(), s.form().draft.environments.map(({ id }) => id)], ['environments.1.id', 'form.moved', ['dev', '', 'live']]);
  s.session.removeFormItem('environments', 1);
  assert.deepEqual([s.focus(), s.said()], ['environments.1.id', 'form.removed']);
  s.session.removeFormItem('environments', 1);
  assert.equal(s.focus(), 'environments.0.id', 'the last one went away: the one before it');
  s.session.removeFormItem('environments', 0);
  assert.equal(s.focus(), 'environments.add', 'none is left: the button that adds one');
  s.session.dropComments(true);
  assert.deepEqual([s.form().draft.dropComments, s.now().unsaved], [true, true]);
});

test('the question names the project, the file, the size of the change and what is lost, and Enter does not write', async () => {
  for (const language of ['en', 'it']) {
    const shown = [];
    const ask = createAskToWrite({ dialog: { showMessageBox: async (_window, options) => { shown.push(options); return { response: shown.length - 1 }; } }, window: () => null, translate: () => translator(language) });
    const what = { name: 'pay\u202Eyap', file: '/work/pay/file.json', creates: false, added: 2, removed: 1, lost: [{ kind: 'field', name: 'tracker.stateMap' }, { kind: 'comment', name: '// read only' }] };
    assert.deepEqual([await ask(what), await ask({ ...what, creates: true, lost: [] })], [false, true]);
    const [first, second] = shown;
    assert.deepEqual([first.defaultId, first.cancelId, first.buttons.length], [0, 0, 2]);
    for (const part of ['pay\uFFFDyap', '/work/pay/file.json', '2', '1', 'tracker.stateMap', '// read only']) assert.ok(`${first.message} ${first.detail}`.includes(part), part);
    assert.notEqual(first.message, second.message, 'a new file is not a changed one');
  }
});

test('every field, group, choice and mistake has its words in both languages', async () => {
  const source = (await Promise.all(['delivery-fields', 'delivery-form'].map((name) => readFile(new URL(`../../src/core/${name}.mjs`, import.meta.url), 'utf8')))).join('\n');
  const mistakes = [...source.matchAll(/code: '([a-z-]+)'|fail\([^;]*, '([a-z-]+)'\)|\? '(secret|required|type)'|return '(secret|required|type|characters|long)'/g)].map((m) => `invalid.${m.slice(1).find(Boolean)}`).concat('invalid.covered');
  const problems = ['syntax', 'twice', 'shape', 'many', 'schema', 'text', 'size', 'link'].map((code) => `form.problem.${code}`);
  assert.ok(new Set(mistakes).size > 15, String(new Set(mistakes).size));
  const fields = FORM.flatMap((group) => group.fields.flatMap((field) => {
    const { label, hint, choice } = wordsOf(group, field);
    return [`form.group.${group.id}`, `form.group.${group.id}.explain`, label, ...(hint ? [hint] : []), ...(field.kind === 'yes-no' ? ['yes', 'no'] : field.choices ?? []).map(choice)];
  }));
  for (const language of ['en', 'it']) assert.deepEqual([...fields, ...mistakes, ...problems].filter((key) => !TEXTS[language][key]), [], language);
});

test('only the last difference counts: a newer one, a refused one or reading again takes the place of the one in the question', async () => {
  const last = async (s) => { s.session.setFormField('tenant', 'cards'); await s.session.reviewForm(); return s.form().review.id; };
  const with_ = (s, tenant) => ({ ...s.form().draft, tenant });
  for (const meanwhile of [(s) => s.ask('config.open', { project: s.folder }), (s) => s.ask('config.review', { project: s.folder, draft: with_(s, 'other') })]) {
    const s = await open(HAND, { answers: [async () => { await meanwhile(s); return true; }] });
    const id = await last(s);
    assert.equal((await s.ask('config.write', { project: s.folder, id })).error, 'not-reviewed');
    assert.deepEqual([s.asked.length, await s.text()], [1, HAND]);
  }
  const s = await open(HAND, { answers: [true] });
  const id = await last(s);
  assert.equal((await s.ask('config.review', { project: s.folder, draft: with_(s, 'Not A Slug') })).data.outcome, 'wrong');
  assert.equal((await s.ask('config.write', { project: s.folder, id })).error, 'not-reviewed');
  assert.deepEqual([s.asked.length, await s.text()], [0, HAND]);
});

test('a page that asks without end gets five questions', async () => {
  const s = await open(HAND, { answers: [] });
  const draft = { ...s.form().draft, tenant: 'cards' };
  let last;
  for (let n = 0; n < 20; n++) {
    const { data } = await s.ask('config.review', { project: s.folder, draft });
    last = await s.ask('config.write', { project: s.folder, id: data.review.id });
  }
  assert.deepEqual([s.asked.length, last.error, await s.text()], [5, 'too-often', HAND]);
});

test('a difference is used once, also when the disk said no', async () => {
  const real = createDeliveryWriter();
  let full = true;
  const writer = { ...real, write: async (...given) => { if (full) throw Object.assign(new Error('full'), { code: 'ENOSPC' }); return real.write(...given); } };
  const s = await open(HAND, { answers: [true, true], writer });
  s.session.setFormField('tenant', 'cards');
  await s.session.reviewForm();
  const request = { project: s.folder, id: s.form().review.id };
  assert.equal((await s.ask('config.write', request)).error, 'not-written');
  full = false;
  assert.equal((await s.ask('config.write', request)).error, 'not-reviewed');
  assert.deepEqual([s.asked.length, await s.text()], [1, HAND]);
});

test('what is typed while the computer answers is neither lost nor taken for what was answered', async () => {
  const s = await open(HAND, { answers: [async () => { await new Promise(setImmediate); s.session.setFormField('tenant', 'late'); assert.equal(s.said(), 'error.busy'); return true; }] });
  s.session.setFormField('tenant', 'cards');
  const asked = s.session.reviewForm();
  s.session.setFormField('tenant', 'other');
  await asked;
  assert.deepEqual([s.form().review, s.form().draft.tenant], [null, 'other'], 'the difference was that of another draft');
  await s.session.reviewForm();
  await s.session.writeForm();
  assert.deepEqual([s.said(), s.form().draft.tenant, await s.text()], ['form.written', 'other', HAND.replace('"payments"', '"other"')]);
});
