/** The page of the answer to an analysis (E-16 and E-17): what a person reads and presses. The commands and the service are the real ones. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';
import { createAskToConfirm } from '../../src/main/confirm.mjs';
import { CommandError } from '../../src/core/command-error.mjs';
import { STATED } from '../../src/core/tasks/may-approve.mjs';
import { definePart } from '../../src/core/part.mjs';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { createSession } from '../../src/core/session.mjs';
import { TEXTS } from '../../src/locales/index.mjs';
import { commands } from '../../src/parts/analysisApproval/computer.mjs';
import approvalPart from '../../src/parts/analysisApproval/part.mjs';
import approvalWords, { OWN_REASONS } from '../../src/parts/analysisApproval/words.mjs';
import analysisPart from '../../src/parts/analysis/part.mjs';
import taskPart from '../../src/parts/task/part.mjs';
import { whole } from '../tasks/analysis-text.mjs';
import { approvalsWorld, LUCA, MARTA, withTable } from '../tasks/approvals.mjs';
import { taskFrom } from '../tasks/platform.mjs';

const at = (name) => fileURLToPath(new URL(name, import.meta.url));
const FOLDER = '/work/orders';
let directory;
let ui;
before(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'approval-page-'));
  const input = path.join(directory, 'entry.jsx');
  await writeFile(input, `export { default as Screen } from ${JSON.stringify(at('../../src/parts/analysisApproval/screen.jsx'))};
export { lookFor } from ${JSON.stringify(at('../../src/ui/theme.mjs'))};
export { mount } from ${JSON.stringify(at('../native/mounted.mjs'))};`);
  const mounted = path.join(directory, 'mounted.mjs');
  await writeFile(mounted, `export * from ${JSON.stringify(at('../native/mounted.mjs'))};
export const useEffect = () => {};
export const useMemo = (make) => make();
export const memo = (one) => one;
export const useRef = () => { throw new Error('useRef'); };
export const useWindowDimensions = () => ({ width: 1280, height: 800 });
export const ScrollView = 'ScrollView';`);
  const bundle = await rolldown({ input, platform: 'node', resolve: { alias: { 'react/jsx-runtime': mounted, react: mounted, 'react-native': mounted }, modules: [at('../../node_modules')] }, onLog: () => {} });
  await bundle.write({ file: path.join(directory, 'out.mjs'), format: 'esm', codeSplitting: false });
  await bundle.close();
  ui = await import(pathToFileURL(path.join(directory, 'out.mjs')).href);
});
after(() => rm(directory, { recursive: true, force: true }));

/** Strict: a key that is not there, or a place that nobody filled, is an error. */
const speak = (language) => (key, values = {}) => {
  const texts = { ...TEXTS[language], ...taskPart.words[language], ...analysisPart.words[language], ...approvalWords[language] };
  if (!Object.hasOwn(texts, key)) throw new Error(`no text: ${key}`);
  const said = texts[key].replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all));
  if (/\{\w+\}/.test(said)) throw new Error(`${key} was not given ${/\{\w+\}/.exec(said)[0]}`);
  return said;
};

async function page(world = approvalsWorld(), { language = 'en' } = {}) {
  const news = [];
  const project = { need: () => FOLDER, folder: () => FOLDER, seen: () => FOLDER, changing: (act) => act };
  const all = commands({ project, tasks: world.services(), tell: (name) => news.push(name) });
  const ask = async (command, input) => {
    if (command === 'app.state') return { ok: true, data: { settings: defaultPreferences(language), person: 'marta', version: '1', project: { name: 'orders', path: FOLDER } } };
    try { return { ok: true, data: structuredClone(await all[command](structuredClone(input))) }; } catch (error) { if (!(error instanceof CommandError)) throw error; return { ok: false, error: error.message }; }
  };
  const session = createSession({ ask, listen: () => {}, parts: [definePart({ id: 'app', commands: ['app.state'] }), approvalPart] });
  await session.start();
  await session.readApproval(world.task.id);
  const platform = { semantics: (given) => given, Radio: 'Radio', Select: 'Select', Icon: 'Icon', monospace: 'monospace', focus() {} };
  const value = { ...ui.lookFor({ dark: false, width: 1280, settings: { density: 'comfortable' }, less: { motion: false } }), platform, t: speak(language), session, parts: [{ id: 'taskApprovers', place: 'page' }], get state() { return session.getState(); } };
  const screen = ui.mount(ui.Screen, { taskId: world.task.id }, value);
  const byId = (id) => screen.find((node) => node.props?.id === id)[0];
  const words = () => {
    const ids = screen.find((node) => node.props?.id).map((node) => node.props.id);
    assert.equal(new Set(ids).size, ids.length, `an id that is there twice: ${ids.filter((id, i) => ids.indexOf(id) !== i)}`);
    return screen.find((node) => node.text !== undefined).map(({ text }) => text).join('\n');
  };
  const press = async (id) => { assert.ok(byId(id), `no ${id}`); assert.ok(!byId(id).props.disabled, `${id} cannot be pressed`); await byId(id).props.onPress(); };
  return { world, session, byId, words, press, news, read: () => session.readApproval(world.task.id), type: (id, text) => byId(id).props.onChangeText(text), focus: () => session.getState().focus.id, status: () => session.getState().status?.key };
}
const LOCAL = () => taskFrom({ provider: 'local', place: '', sourceId: 'LOCAL-t7kq2m' });

describe('before a yes', () => {
  test('the page says the version, the checks, who may answer, what follows and what is written', async () => {
    const s = await page();
    assert.match(s.words(), /Version 1 of the analysis[\s\S]*What will happen\nSomething about outcome\.[\s\S]*docs\/tasks\/70\/analysis\.md[\s\S]*sha256:[0-9a-f]{64}[\s\S]*Every part is written[\s\S]*None is open\.[\s\S]*It is read again before the yes[\s\S]*Account 9919[\s\S]*This is you\.[\s\S]*May approve[\s\S]*Never[\s\S]*The yes does not start it\.[\s\S]*analysis\/70\ndocs\/tasks\/70\/approvals\/[\s\S]*asks you twice[\s\S]*Nothing on the platform enforces it/);
    assert.equal(s.byId('approval-lets-code'), undefined);
  });

  test('a time is in the language of the app, not in the one of the computer', async () => {
    assert.match((await page()).words(), /Last read Dec 25, 2026/);
    assert.match((await page(approvalsWorld(), { language: 'it' })).words(), /Letto l’ultima volta: 25 dic 2026/);
  });

  test('a yes is given with one press, and the page then says who, when and to what', async () => {
    const s = await page();
    await s.press('approve-analysis');
    assert.deepEqual([s.status(), s.focus(), s.news], ['analysisApproval.said.done', 'panel-analysisApproval', ['task']]);
    assert.match(s.words(), /Version 1 is approved[\s\S]*Account 9919[\s\S]*When the analysis or the text of the task changes, it lapses/);
    assert.equal(s.byId('approve-analysis'), undefined);
    assert.ok(s.byId('withdraw-approval'));
  });

  test('each no of the analysis that lets somebody go is named', async () => {
    const s = await page(approvalsWorld({ text: whole({ changes: withTable({ code: { answer: 'no', point: 'Only texts' }, 'customer-data': { answer: 'no', point: 'Risks' } }) }) }));
    assert.match(s.words(), /no code changes[\s\S]*“Only texts”[\s\S]*security check can be left out[\s\S]*“Risks”/);
  });

  test('why it cannot be pressed is beside the button, in both languages', async () => {
    const rows = [
      [{ text: whole({ questions: '- [ ] And then?' }) }, /A question that blocks is still open/, /Una domanda che blocca è ancora aperta/], [{ text: whole({ risks: null }) }, /Something is missing in the analysis/, /Nell’analisi manca qualcosa/],
      [{ approvers: [] }, /does not say who may approve/, /non dice chi può approvare/], [{ approvers: [LUCA] }, /You are Account 9919, and you are not on the list[\s\S]*the turn of somebody who is/, /non sei nell’elenco/],
      [{ writer: 'marta@example.invalid' }, /somebody else gives the yes/, /il sì lo dà un’altra persona/], [{ task: LOCAL() }, /Send it to the platform first/, /Prima mandala alla piattaforma/],
      [{ unread: { me: null } }, /does not know your account/, /non conosce il tuo account/], [{ unread: { rules: { state: 'not-fetched' } } }, /was not read from the main branch/, /non è stato letto dal ramo principale/],
      [{ unread: { unsent: ['x'] } }, /versions that the others do not see/, /versioni che gli altri non vedono/], [{ unread: { relation: 'apart', unsent: null } }, /have parted/, /si sono divisi/],
    ];
    for (const [given, en, it] of rows) {
      for (const [language, words] of [['en', en], ['it', it]]) {
        const s = await page(approvalsWorld(given), { language });
        assert.match(s.words(), words);
        assert.deepEqual([s.byId('approve-analysis').props.disabled, s.byId('approve-analysis').props.describedBy, Boolean(s.byId('approval-why'))], [true, 'approval-why', true]);
      }
    }
  });

  test('when nobody may approve, the way to write who does is beside the reason', async () => {
    const s = await page(approvalsWorld({ approvers: [] }));
    assert.ok(s.byId('write-approvers'));
    assert.equal((await page()).byId('write-approvers'), undefined);
  });

  test('when git does not say who the person is the page says that, before a yes and when theirs cannot be judged', async () => {
    const silent = () => { throw new CommandError('analysis-git-silent'); };
    for (const [author, en, it] of [[silent, /git did not say what your name is/, /git non ha detto come ti chiami/], [() => null, /git does not know your name/, /git non conosce il tuo nome/]]) {
      for (const [language, words] of [['en', en], ['it', it]]) {
        const world = approvalsWorld({ writer: 'marta@example.invalid', unread: { author } });
        const s = await page(world, { language });
        assert.match(s.words(), words);
        assert.equal(s.byId('approve-analysis').props.disabled, true);
        world.add({});
        await s.read();
        assert.match(s.words(), /The answers that are there cannot be read|Le risposte che ci sono non si riescono a leggere/);
        assert.match(s.words(), words);
        assert.equal(s.byId('approve-analysis'), undefined);
        assert.doesNotMatch(s.words(), /It takes the network|Serve la rete/);
      }
    }
  });

  test('what stops it at the press is said, and nothing is written', async () => {
    const s = await page();
    s.world.platformTask = taskFrom({ text: 'Another.' });
    await s.press('approve-analysis');
    assert.match(s.words(), /^.\nNothing was written\nThe text of the task on the platform is another one/);
    s.world.platformTask = s.world.task;
    s.world.outcome = 'refused';
    await s.press('approve-analysis');
    assert.match(s.words(), /The branch is no longer where it was/);
    s.world.agreed = false;
    await s.press('approve-analysis');
    assert.deepEqual([s.status(), s.byId('approval-refused'), s.world.here], ['analysisApproval.said.cancelled', undefined, []]);
  });

  test('a file that is no answer, and one that may take the yes back, are named', async () => {
    for (const [language, strange, unclear] of [['en', /files that count for nothing[^\n]*: notes\.txt\./, /may take the yes back: 2\.json, in the folder/], ['it', /file che non contano nulla[^\n]*: notes\.txt\./, /potrebbe ritirarlo: 2\.json, nella cartella/]]) {
      const world = approvalsWorld();
      await world.approve();
      world.strange = [{ number: null, name: 'notes.txt', text: 'x' }];
      assert.match((await page(world, { language })).words(), strange);
      world.there = [...world.there, null];
      const s = await page(world, { language });
      assert.match(s.words(), unclear);
      assert.equal(s.byId('approve-analysis'), undefined);
    }
  });

  test('for a task that is only here, a branch that is open in a folder is named', async () => {
    for (const [language, words] of [['en', /open in this folder: \/work\/beside\./], ['it', /aperto in questa cartella: \/work\/beside\./]]) {
      const s = await page(approvalsWorld({ task: taskFrom({ provider: 'local', place: '', sourceId: 'LOCAL-t7kq2m' }), members: [], writer: 'marta@example.invalid' }), { language });
      s.world.openIn = '/work/beside';
      await s.press('approve-analysis');
      assert.match(s.words(), words);
    }
  });

  test('an answer that nobody knows is looked for, and cannot be given again until then', async () => {
    const s = await page();
    s.world.outcome = 'unknown';
    await s.press('approve-analysis');
    assert.match(s.words(), /Nobody knows whether the last thing sent[\s\S]*First look whether the last thing sent arrived/);
    assert.equal(s.byId('approve-analysis').props.disabled, true);
    s.world.looked = 'done';
    await s.press('look-approval');
    assert.match(s.words(), /Version 1 is approved/);
  });

  test('no analysis, one that is not read, and answers that are not read', async () => {
    const s = await page();
    s.world.rules = { state: 'not-fetched' };
    s.world.add({});
    await s.read();
    s.world.now = new Date('2026-12-25T10:05:00Z');
    await s.read();
    assert.match(s.words(), /The answers that are there cannot be read[\s\S]*the app lets no step go on/);
    assert.equal(s.byId('approve-analysis'), undefined);
    const world = approvalsWorld();
    const services = world.services;
    for (const [state, words] of [['absent', /There is no version to approve yet/], ['too-large', /The analysis cannot be read[\s\S]*Nothing was written/]]) {
      world.services = () => ({ ...services(), approvals: { look: async () => ({ state }) } });
      assert.match((await page(world)).words(), words);
    }
    world.services = () => ({ ...services(), approvals: null });
    assert.match((await page(world)).words(), /The answers cannot be read\n/);
  });
});

describe('after a yes', () => {
  const approved = async (more) => { const s = await page(approvalsWorld(more)); await s.press('approve-analysis'); return s; };

  test('it is taken back with a reason, and what was typed stays when the dialog gets a no', async () => {
    const s = await approved();
    await s.press('withdraw-approval');
    assert.deepEqual([s.focus(), s.byId('send-withdrawal').props.disabled], ['approval-reason', true]);
    s.type('approval-reason', 'I read it wrong');
    s.world.agreed = false;
    await s.press('send-withdrawal');
    assert.equal(s.byId('approval-reason').props.value, 'I read it wrong');
    s.world.agreed = true;
    await s.press('send-withdrawal');
    assert.match(s.words(), /The approval no longer counts[\s\S]*It was taken back[\s\S]*I read it wrong[\s\S]*Approve version 1/);
  });

  test('after the merge a withdrawal has to be merged too, and the page says so before it and until it is, in both languages', async () => {
    const SAID = {
      en: [/The main branch has a yes to this version already\. The withdrawal goes on the branch analysis\/70, which has to be merged too/, /The withdrawal is not on the main branch yet\. Merge the branch analysis\/70/],
      it: [/Sul ramo principale c’è già un sì a questa versione\. Il ritiro va sul ramo analysis\/70, e anche quel ramo va unito/, /Il ritiro non è ancora sul ramo principale\. Unisci il ramo analysis\/70/],
    };
    for (const [language, [before, until]] of Object.entries(SAID)) {
      const world = approvalsWorld();
      await world.approve();
      const s = await page(world, { language });
      const isSaid = () => [before, until].map((one) => one.test(s.words()));
      await s.press('withdraw-approval');
      assert.deepEqual(isSaid(), [false, false], 'before the merge there is nothing to say');
      world.onMain = ['1.json'];
      await s.read();
      assert.deepEqual(isSaid(), [true, false]);
      s.type('approval-reason', 'Wrong');
      world.outcome = 'cancelled';
      await s.press('send-withdrawal');
      assert.deepEqual(isSaid(), [false, false], 'as long as it is not sent there is nothing to merge');
      world.outcome = 'done';
      await s.press('write-withdrawal');
      assert.deepEqual(isSaid(), [false, true]);
      world.onMain = ['1.json', '2.json'];
      await s.read();
      assert.deepEqual(isSaid(), [false, false]);
    }
  });

  test('nothing is said about merging when the main branch has the yes and its withdrawal, and only a second yes is on the branch', async () => {
    const world = approvalsWorld();
    await world.approve();
    await world.withdraw();
    await world.approve();
    world.onMain = ['1.json', '2.json'];
    const s = await page(world);
    await s.press('withdraw-approval');
    assert.doesNotMatch(s.words(), /has to be merged too/);
    s.type('approval-reason', 'Wrong');
    await s.press('send-withdrawal');
    assert.match(s.words(), /It was taken back/);
    assert.doesNotMatch(s.words(), /not on the main branch yet/);
  });

  test('when the platform lost the answers the page says so, does not name a branch to merge, and offers to write them again, in both languages', async () => {
    for (const [language, gone] of [['en', /The platform does not have all these answers any more/], ['it', /La piattaforma non ha più tutte queste risposte/]]) {
      const world = approvalsWorld();
      await world.approve();
      await world.withdraw();
      // Those who ask within ten seconds share one answer.
      Object.assign(world, { onMain: ['1.json'], latest: 'gone', now: new Date(world.now.getTime() + 11_000) });
      const s = await page(world, { language });
      assert.match(s.words(), gone);
      assert.equal(s.byId('approval-to-merge'), undefined);
      assert.ok(s.byId('approve-analysis').props.disabled);
      await s.press('restore-answers');
      assert.doesNotMatch(s.words(), gone);
      assert.ok(s.byId('approval-to-merge'), 'the branch is there again, to be merged');
      await s.press('approve-analysis');
      assert.ok(s.byId('approval-given'));
    }
  });

  test('the yes to a later version, which the main branch does not have, is taken back without a word about merging', async () => {
    const world = approvalsWorld();
    await world.approve();
    world.save(whole({ changes: withTable({}), risks: 'Newer.' }));
    await world.approve();
    world.onMain = ['1.json'];
    const s = await page(world);
    await s.press('withdraw-approval');
    assert.doesNotMatch(s.words(), /has to be merged too/);
    s.type('approval-reason', 'Wrong');
    await s.press('send-withdrawal');
    assert.match(s.words(), /It was taken back/);
    assert.doesNotMatch(s.words(), /not on the main branch yet/);
  });

  test('one that is not written yet says that the others do not see it, and can be written or dropped', async () => {
    const s = await approved();
    s.world.outcome = 'cancelled';
    await s.press('withdraw-approval');
    s.type('approval-reason', 'Wrong');
    await s.press('send-withdrawal');
    assert.match(s.words(), /the others do not see it yet[\s\S]*The computers of the others can go on[\s\S]*The reason: Wrong[\s\S]*You did not agree to sending it/);
    assert.equal(s.byId('approve-analysis').props.disabled, true);
    Object.assign(s.world, { me: null, rules: { state: 'not-fetched' }, now: new Date('2026-12-25T10:05:00Z') });
    await s.read();
    assert.match(s.words(), /the others do not see it yet[\s\S]*The answers that are there cannot be read[\s\S]*The approval no longer counts[\s\S]*It was taken back/, 'without a network too');
    assert.ok(s.byId('write-withdrawal'));
    Object.assign(s.world, { me: MARTA, rules: approvalsWorld().rules, now: new Date('2026-12-25T10:10:00Z') });
    await s.press('drop-withdrawal');
    assert.match(s.words(), /Version 1 is approved/);
  });

  test('without a network one that waits is said as taken back, and never as something that nobody knows', async () => {
    const world = approvalsWorld();
    await world.approve();
    Object.assign(world, { rules: { ...world.rules, state: 'not-fetched', text: null }, me: null });
    await world.withdraw();
    world.now = new Date(world.now.getTime() + 11_000);
    const s = await page(world);
    assert.match(s.words(), /You took the yes back[\s\S]*The answers that are there cannot be read\.[\s\S]*It was taken back\./);
    assert.doesNotMatch(s.words(), /nobody knows whether/);
    assert.ok(s.byId('read-approval'));
  });

  test('of a version whose address nobody has an account for, the page names the address before the yes, in both languages', async () => {
    for (const [language, word] of [['en', /belong to no known account[\s\S]*x\uFFFD@example\.invalid, version 1/], ['it', /non appartengono a nessun account noto[\s\S]*x\uFFFD@example\.invalid, versione 1/]]) {
      const s = await page(approvalsWorld({ writer: 'x\u202E@example.invalid' }), { language });
      assert.match(s.words(), word);
      assert.equal(s.byId('approve-analysis').props.disabled, false);
      await s.press('approve-analysis');
      assert.doesNotMatch(s.words(), /Stated by the approver/, 'the sentence of the file is said in the language of the page');
      assert.equal((await page(approvalsWorld(), { language })).byId('approval-unplaced'), undefined);
    }
  });

  test('another person sees the yes and cannot take it back', async () => {
    const world = approvalsWorld({ approvers: [MARTA, LUCA], writer: 'x@example.invalid', unread: { me: LUCA } });
    world.add({ reason: STATED });
    const other = await page(world);
    assert.match(other.words(), /Version 1 is approved[\s\S]*Their word[\s\S]*stated that they did not write it, and nobody checked it[\s\S]*Only who gave this yes can take it back/);
    assert.equal(other.byId('withdraw-approval'), undefined);
  });

  test('when the analysis or the task changes the page shows the words before and after, and it can be approved again', async () => {
    const s = await approved();
    s.world.save(whole({ changes: withTable({}), risks: 'Newer \u202Erisks.' }));
    await s.read();
    assert.match(s.words(), /The approval no longer counts[\s\S]*The analysis changed after the yes[\s\S]*Something about risks\.[\s\S]*Newer \uFFFDrisks\.[\s\S]*Last saved by Luca[\s\S]*What was written so far stays[\s\S]*Version 2 of the analysis/);
    await s.press('approve-analysis');
    assert.match(s.words(), /Version 2 is approved/);
    s.world.task.fields.text.read = 'By hand.';
    await s.read();
    assert.match(s.words(), /The text of the task changed after the yes[\s\S]*By hand\.[\s\S]*does not know who changed it/);
    const elsewhere = approvalsWorld();
    elsewhere.add({ subject: { ...JSON.parse(s.world.there[0]).subject, version: 1, task: `sha256:${'c'.repeat(64)}` } });
    assert.match((await page(elsewhere)).words(), /The words of then are not on this computer/);
  });

  test('a byte order mark that came is said in words', async () => {
    for (const [language, words] of [['en', /The analysis changed after the yes[\s\S]*now begins with a byte order mark/], ['it', /adesso comincia con un segno/]]) {
      const s = await page(approvalsWorld(), { language });
      await s.press('approve-analysis');
      s.world.save(`\ufeff${s.world.versions[0].text}`);
      await s.read();
      assert.match(s.words(), words);
      assert.doesNotMatch(s.words(), /[\ufeff\ufffd]/);
    }
  });

  test('a no and the answers that do not count are said', async () => {
    const world = approvalsWorld();
    world.add({ by: LUCA });
    world.add({ answer: 'no', reason: 'Too much.' });
    assert.match((await page(world)).words(), /do not count: 1\.[\s\S]*The answer to version 1 was no[\s\S]*Too much\.[\s\S]*Approve version 1/);
  });
});

test('the dialog of the system can say each question, in both languages', async () => {
  const world = approvalsWorld({ task: LOCAL(), members: [], writer: 'marta@example.invalid', text: whole({ changes: withTable({ code: { answer: 'no', point: 'Only texts' }, 'customer-data': { answer: 'no', point: 'Risks' } }) }) });
  await world.approve();
  const platform = approvalsWorld();
  await platform.approve();
  Object.assign(platform, { outcome: 'cancelled' });
  await platform.withdraw('w'.repeat(200));
  await platform.drop();
  const all = [...world.dialogs, ...platform.dialogs];
  assert.equal(all.length, 4);
  for (const language of ['en', 'it']) {
    const shown = [];
    const askToConfirm = createAskToConfirm({ dialog: { showMessageBox: async (_, box) => { shown.push(box); return { response: 0 }; } }, window: () => null, translate: () => (key, values) => (values ? speak(language)(key, values) : approvalWords[language][key]) });
    for (const one of all) await askToConfirm(one);
    assert.ok(shown.some(({ detail }) => detail.includes('w'.repeat(200)) && !detail.includes('…')), 'the reason is seen whole');
  }
});

test('every reason has its words in both languages, and both have the same keys', () => {
  assert.deepEqual(Object.keys(approvalWords.en).sort(), Object.keys(approvalWords.it).sort());
  for (const reason of OWN_REASONS) assert.ok(approvalWords.en[`analysisApproval.stop.${reason}`], reason);
});
