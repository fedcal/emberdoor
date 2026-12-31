/** A file of the project can hold more than a page can draw. What is left out is counted and said, never dropped in silence. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { replaceAt } from '../../src/core/at.mjs';
import { createDemoCycle } from '../../src/core/demo-cycle.mjs';
import { readDelivery } from '../../src/core/delivery-file.mjs';
import { createSession } from '../../src/core/session.mjs';
import { openForm } from '../../src/core/delivery-form.mjs';
import { reviewOf } from '../../src/core/delivery-review.mjs';
import { translator } from '../../src/locales/index.mjs';
import { createCommands } from '../../src/main/commands.mjs';
import { createAskToWrite } from '../../src/main/confirm.mjs';
import { createRecovery } from '../../src/main/recovery.mjs';
import { PARTS } from '../../src/parts/index.mjs';
import { testHost } from '../host.mjs';
import { processorMs } from '../processor.mjs';

const STRICT = readFileSync(new URL('../delivery.fixture.json', import.meta.url), 'utf8');
const inFile = (change) => { const file = JSON.parse(STRICT); change(file); return JSON.stringify(file, null, 1); };
const edit = (draft, changes) => Object.entries(changes).reduce((next, [name, value]) => replaceAt(next, name, value), draft);
const environment = (i) => ({ schema: 'environment.v1', id: `e${i}`, role: 'other', order: i + 1 });

test('a list with more items than a delivery file may have is not made a form, and the page says how many there are', () => {
  const started = process.cpuUsage();
  const huge = JSON.stringify({ ...JSON.parse(STRICT), components: Array(80_000).fill({}) });
  const { state, draft, problem } = openForm(huge);
  assert.deepEqual([state, draft, problem.code, problem.field, problem.count, problem.most], ['unreadable', null, 'many', 'components', 80_000, 50]);
  assert.throws(() => reviewOf(huge, openForm(null).draft), /not open/);
  assert.ok(processorMs(started) < 2_000);
  for (const [change, field, most] of [[(f) => { f.environments = Array.from({ length: 51 }, (_, i) => environment(i)); }, 'environments', 50], [(f) => { f.environments[1].approvers = Array(21).fill({ provider: 'github', accountId: '1' }); }, 'environments.1.approvers', 20]]) {
    assert.deepEqual([openForm(inFile(change)).problem.field, openForm(inFile(change)).problem.most], [field, most]);
  }
  assert.equal(openForm(inFile((f) => { f.environments = Array.from({ length: 50 }, (_, i) => environment(i)); })).state, 'found', 'as many as it may have');
  for (const language of ['en', 'it']) assert.match(translator(language)('form.problem.many', { line: 5, what: 'Parts', count: 80_000, most: 50 }), /80000.*50/);
});

test('the page of the project shows the first environments of the releases, and how many there are', () => {
  const { state, environments, total } = readDelivery(inFile((f) => { f.environments = Array.from({ length: 70 }, (_, i) => environment(i)).toReversed(); }));
  assert.deepEqual([state, environments.length, total, environments[0].id, environments.at(-1).id], ['found', 50, 70, 'e0', 'e49']);
  assert.equal(readDelivery(STRICT).total, 3);
  assert.equal(readDelivery(null).total, 0);
});

test('names that no field shows are given up to fifty, clean, and the others are counted', () => {
  const many = openForm(inFile((f) => { for (let i = 0; i < 80; i += 1) f[`x${i}`] = 1; }));
  assert.deepEqual([many.kept.length, many.keptMore], [50, 30]);
  const one = openForm(inFile((f) => { f['pay\u202Eyap\n'] = 1; }));
  assert.deepEqual([one.kept, one.keptMore], [['pay\uFFFDyap\uFFFD'], 0]);
});

test('thousands of credentials under long names make a short answer, which counts all of them', async () => {
  const token = `gh${'p'}_${'a1B2c3D4e5F6g7H8i9J0'}`;
  const tokens = Array.from({ length: 8_000 }, (_, i) => `"${token}${i % 10}"`).join();
  const depth = 60;
  const name = (i) => `${'n'.repeat(190)}${i}`;
  const nested = `${Array.from({ length: depth }, (_, i) => `{"${name(i)}":`).join('')}[${tokens}]${'}'.repeat(depth)}`;
  const text = `// ${token}x\n${STRICT.trimEnd().replace(/\}$/, `,"x": ${nested}}`)}`;
  assert.ok(text.length < 256 * 1024, 'a file that the app reads');
  const form = openForm(text);
  assert.deepEqual([form.errors.length, form.errorsMore], [50, 8_001 - 50]);
  assert.ok(form.errors.every(({ field, line }) => [...field].length <= 201 && line === 1 + STRICT.trimEnd().split('\n').length), 'each says its line');
  const s = await open(text);
  const wrong = await s.review({ tenant: 'cards' });
  assert.deepEqual([wrong.outcome, wrong.errors.length, wrong.errorsMore], ['wrong', 50, 8_001 - 50]);
  assert.ok(JSON.stringify([form, wrong]).length < 100_000, `${JSON.stringify([form, wrong]).length} letters`);
});

test('what is wrong in a field is always given, whatever else is wrong', () => {
  const token = `gh${'p'}_${'a1B2c3D4e5F6g7H8i9J0'}`;
  const { errors, errorsMore } = openForm(inFile((f) => { f.tenant = 'Not A Slug'; f.x = Array(80).fill(token); f.components = Array.from({ length: 50 }, () => ({ id: 'A B', path: '/x', stack: 'S S' })); }));
  assert.equal(errors.filter(({ code }) => code !== 'hidden-secret').length, 1 + 150);
  assert.deepEqual([errors.filter(({ code }) => code === 'hidden-secret').length, errorsMore], [50, 30]);
  assert.equal(openForm(STRICT).errorsMore, 0);
});

/** The commands on a file, with the question of the system answered. */
async function open(text) {
  const asked = [];
  const folder = '/work/pay';
  const writer = { read: async () => ({ text, problem: null, folder: 'state', other: null }), write: async () => 'written' };
  const commands = await createCommands(PARTS, testHost({ cycle: { read: createDemoCycle().read }, writer, askToWrite: async (what) => { asked.push(what); return false; }, chooseFolder: async () => folder }));
  await commands['project.choose']();
  const form = await commands['config.open']({ project: folder });
  const review = (changes) => commands['config.review']({ project: folder, draft: edit(form.draft, changes) });
  return { asked, review, async write(changes) {
    const { review } = await commands['config.review']({ project: folder, draft: edit(form.draft, changes) });
    await commands['config.write']({ project: folder, id: review.id });
    return review;
  } };
}
async function questionOf(what, language = 'en') {
  let shown;
  const dialog = { showMessageBox: async (_window, options) => { shown = options; return { response: 0 }; } };
  await createAskToWrite({ dialog, window: () => null, translate: () => translator(language) })(what);
  return shown.detail;
}

test('a difference with tens of thousands of comments gives the page and the question a part, and says how much is left', async () => {
  const s = await open(`${'//a\n'.repeat(60_000)}${STRICT}`);
  const review = await s.write({ dropComments: true });
  assert.deepEqual([review.lost.length, review.lostMore, review.lines.length], [200, 59_800, 2_000]);
  assert.ok(review.linesMore >= 58_000 && review.linesMore < 58_010, String(review.linesMore));
  assert.equal(review.removed, 60_000, 'the count is of all of them');
  for (const language of ['en', 'it']) {
    const question = await questionOf(s.asked[0], language);
    assert.ok(question.split('\n').length < 30, `${question.split('\n').length} lines`);
    assert.match(question, /59990/);
  }
});

test('the question names what changes, whatever the page showed', async () => {
  const s = await open(STRICT);
  await s.write({ 'environments.2.url': 'https://new.example', 'environments.2.approvers': [{ provider: 'github', accountId: '4242', from: null }], 'environments.0.id': 'dev' });
  const question = await questionOf(s.asked[0]);
  for (const name of ['environments.produzione.url', 'environments.produzione.approvers.4242', 'environments.sviluppo.id']) assert.ok(question.includes(name), `${name} in ${question}`);
});

test('a page that ends is opened again, a few times, and then the app says so and closes', () => {
  let at = 0;
  const calls = [];
  const recovery = createRecovery({ reload: () => calls.push('reload'), giveUp: () => calls.push('give up'), now: () => at });
  recovery.ended({ reason: 'clean-exit' });
  assert.deepEqual([calls, recovery.takeNews()], [[], false], 'a page that was closed is no accident');
  recovery.ended({ reason: 'oom' });
  assert.deepEqual([calls, recovery.takeNews(), recovery.takeNews()], [['reload'], true, false], 'it is said once');
  recovery.ended({ reason: 'crashed' }); recovery.ended({ reason: 'crashed' }); recovery.ended({ reason: 'crashed' });
  assert.deepEqual(calls, ['reload', 'reload', 'reload', 'give up']);
  at = 61_000;
  recovery.ended({ reason: 'crashed' });
  assert.equal(calls.at(-1), 'reload', 'long after, it is another accident');
});

test('a page that was opened again says so, also after the project has started its own work', async () => {
  const project = { name: 'pay', path: '/work/pay' };
  const found = { state: 'found', version: '1.0', enabled: true };
  const start = async (restarted) => {
    const answers = { 'jira.read': { state: 'none' }, 'app.state': { settings: { language: 'en', theme: 'system' }, person: '', version: '', project, restarted }, 'delivery.read': readDelivery(STRICT), 'project.inspect': { node: found, claude: found, emberdoor: found } };
    const session = createSession({ parts: PARTS, ask: async (command) => { await new Promise(setImmediate); return { ok: true, data: answers[command] ?? null }; } });
    await session.start();
    const { status } = session.getState();
    return [status?.beside?.key, status?.key];
  };
  assert.ok((await start(true)).includes('app.restarted'));
  assert.ok(!(await start(false)).includes('app.restarted'));
});
