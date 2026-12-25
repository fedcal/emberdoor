/** The pages of the analysis (E-13 and E-14): what a person reads, writes and presses there. The answers are made by the real commands, on versions in memory. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';
import { definePart } from '../../src/core/part.mjs';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { createSession } from '../../src/core/session.mjs';
import { CommandError } from '../../src/core/command-error.mjs';
import { TEXTS } from '../../src/locales/index.mjs';
import { commands } from '../../src/parts/analysis/computer.mjs';
import analysisPart from '../../src/parts/analysis/part.mjs';
import documentsPart from '../../src/parts/documents/part.mjs';
import taskPart from '../../src/parts/task/part.mjs';
import { createDrafts } from '../../src/services/tasks/drafts.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { whole } from '../tasks/analysis-text.mjs';
import { taskFrom } from '../tasks/platform.mjs';

const at = (name) => fileURLToPath(new URL(name, import.meta.url));
const FOLDER = '/work/orders';
let directory;
let ui;
before(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'analysis-page-'));
  const input = path.join(directory, 'entry.jsx');
  await writeFile(input, `export { default as Screen } from ${JSON.stringify(at('../../src/parts/analysis/screen.jsx'))};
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
  const texts = { ...TEXTS[language], ...documentsPart.words[language], ...taskPart.words[language], ...analysisPart.words[language] };
  if (!Object.hasOwn(texts, key)) throw new Error(`no text: ${key}`);
  const said = texts[key].replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all));
  if (/\{\w+\}/.test(said)) throw new Error(`${key} was not given ${/\{\w+\}/.exec(said)[0]}`);
  return said;
};

/** A branch in memory: each version is a commit with a number for a name. */
function branchOf(texts, more) {
  let versions = [];
  const add = (text, by = 'Luca Conti') => { const number = versions.length + 1; versions = [...versions, { number, commit: String(number).repeat(40), by, at: '2026-12-25T10:00:00Z', text }]; return versions.at(-1).commit; };
  texts.forEach((text) => add(text));
  return {
    add,
    read: async () => (versions.length === 0 ? { state: 'absent' } : { state: 'found', language: 'en', path: 'docs/tasks/70/analysis.md', commit: versions.at(-1).commit, text: versions.at(-1).text, versions, relation: 'only-here', isMerged: false, unsent: versions.map(({ commit }) => commit), there: null, start: 'a'.repeat(40), ...more }),
    author: async () => ({ name: 'Marta Riva', email: 'marta@example.invalid' }),
    save: async (_, { text, seen }) => ((versions.at(-1)?.commit ?? null) === seen ? { ok: true, commit: add(text, 'Marta Riva') } : { ok: false, detail: 'other-version' }),
    sent: async () => true,
  };
}

const PREVIEW = { state: 'ready', preview: { id: 'p', account: 'marta', change: { place: 'example/orders', target: 'analysis/70' }, calls: [{ what: 'commit', before: null, after: '1'.repeat(40), more: [{ name: 'message', value: 'Analysis\u202E of 70' }, { name: 'files', value: '+one\n-two' }] }] } };

async function page({ texts = [whole()], language = 'en', local = false, found = {}, agreed = true, store = createMemoryStore().store, sent = { outcome: 'done', calls: [{ outcome: 'done', after: '1'.repeat(40) }] }, prepared = PREVIEW } = {}) {
  const task = taskFrom(local ? { provider: 'local', place: '', sourceId: 'LOCAL-t7kq2m' } : {});
  const project = { folder: () => FOLDER, need: () => FOLDER, seen: () => FOLDER, changing: (act) => act };
  const branch = branchOf(texts, found);
  const news = [];
  let isFull = false;
  const kept = createDrafts({ dataStore: store, project });
  const drafts = { ...kept, save: async (...given) => { if (isFull) throw new CommandError('draft-not-written'); return kept.save(...given); } };
  const tasks = { store: { read: async () => task }, drafts, facts: { give() {}, read: async () => ({ taskNow: `sha256:${'0'.repeat(64)}` }) }, writes: { prepare: async () => prepared, send: async () => sent } };
  const all = commands({ project, tasks, delivery: { read: async () => ({ state: 'found', repository: 'example/orders' }) }, tell: () => {}, askToConfirm: async () => agreed }, { branch });
  const ask = async (command, input) => {
    if (command === 'app.state') return { ok: true, data: { settings: defaultPreferences(language), person: 'marta', version: '1', project: { name: 'orders', path: FOLDER } } };
    try { return { ok: true, data: await all[command](structuredClone(input)) }; } catch (error) { if (!(error instanceof CommandError)) throw error; return { ok: false, error: error.message }; }
  };
  const session = createSession({ ask, listen: (name, hear) => news.push([name, hear]), parts: [definePart({ id: 'app', commands: ['app.state'] }), analysisPart] });
  await session.start();
  await session.readAnalysis(task.id);
  const look = ui.lookFor({ dark: false, width: 1280, settings: { density: 'comfortable' }, less: { motion: false } });
  const platform = { semantics: (given) => given, Radio: 'Radio', Select: 'Select', Icon: 'Icon', monospace: 'monospace', focus() {} };
  const value = { ...look, platform, t: speak(language), session, get state() { return session.getState(); } };
  const screen = ui.mount(ui.Screen, { taskId: task.id }, value);
  const byId = (id) => screen.find((node) => node.props?.id === id)[0];
  const words = () => {
    const ids = screen.find((node) => node.props?.id).map((node) => node.props.id);
    assert.equal(new Set(ids).size, ids.length, `an id that is there twice: ${ids.filter((id, i) => ids.indexOf(id) !== i)}`);
    return screen.find((node) => node.text !== undefined).map(({ text }) => text).join('\n');
  };
  return { session, branch, byId, words, store, news, fill: (full) => { isFull = full; }, press: async (id) => { assert.ok(byId(id), `no ${id}`); assert.ok(!byId(id).props.disabled, `${id} cannot be pressed`); await byId(id).props.onPress(); }, type: (id, text) => byId(id).props.onChangeText(text), focus: () => session.getState().focus.id, status: () => session.getState().status?.key };
}
const TWO = whole({ risks: 'One.\n\nTwo.' });
const until = async (is) => { for (let i = 0; i < 200 && !is(); i += 1) await new Promise((go) => { setTimeout(go, 20); }); assert.ok(is()); };

describe('reading', () => {
  test('a task without an analysis says where it would be', async () => {
    const s = await page({ texts: [] });
    assert.match(s.words(), /This task has no analysis yet[\s\S]*analysis\/70[\s\S]*docs\/tasks\/70\/analysis\.md[\s\S]*docs\/tasks\/70\/analisi\.md/);
    assert.equal(s.byId('correct-analysis'), undefined);
  });

  test('a whole one is a document with its summary, its version and who else sees it', async () => {
    const s = await page();
    assert.match(s.words(), /Saved here, and not seen by the others yet: 1[\s\S]*Complete, to read[\s\S]*Something about outcome\.[\s\S]*No question is open\.[\s\S]*Version 1[\s\S]*Saved by Luca Conti[\s\S]*Commit 11111111\.[\s\S]*Move a booking/);
    assert.equal(s.byId('analysis-missing'), undefined);
  });

  test('what is missing is named above everything, and an open question is shown', async () => {
    const s = await page({ texts: [whole({ risks: null, questions: '- [ ] And the shop?' })] });
    assert.match(s.words(), /^✕\nSomething is missing in this analysis, so nobody can approve it\.[\s\S]*The part “Risks” is missing or empty\.[\s\S]*Not complete[\s\S]*Questions without an answer: 1\.[\s\S]*And the shop\?/);
  });

  test('what is opened and never closed is named with its line, in either language', async () => {
    const texts = [whole({ goal: 'Why.\n\n<!-- a note', risks: 'Many.\n\n<PRE>' })];
    assert.match((await page({ texts })).words(), /nobody can approve it\.[\s\S]*Line 7 opens <!-- and nothing closes it[\s\S]*Line 29 opens <pre> and nothing closes it[\s\S]*Complete the text/);
    assert.match((await page({ texts, language: 'it' })).words(), /La riga 7 apre <!-- e niente lo chiude/);
  });

  test('an older version is read as it was, says so, and is not corrected', async () => {
    const s = await page({ texts: [whole(), whole({ risks: 'Newer.' })] });
    await s.session.showAnalysisVersion(1);
    assert.match(s.words(), /Not the last version[\s\S]*You are reading an earlier version\. The one of now is version 2\./);
    assert.equal(s.byId('correct-analysis'), undefined);
    await s.news.find(([name]) => name === 'task')[1]();
    assert.equal(s.session.getState().analysis.data.number, 1, 'and stays open when something about the task changes');
  });

  test('why it cannot be read is said, in either language', async () => {
    for (const state of ['no-repository', 'two-languages', 'other-name', 'not-a-file', 'too-large', 'not-utf8', 'history-not-read', 'git-refused']) {
      const [en, it] = await Promise.all(['en', 'it'].map((language) => page({ language, found: { state } })));
      assert.match(en.words(), /The analysis cannot be read[\s\S]*The file was not touched\./);
      assert.match(it.words(), /L’analisi non si riesce a leggere/);
    }
  });

  test('a link of the document leads to a title of it and nowhere else', async () => {
    const s = await page({ texts: [whole({ risks: '[goal](#goal) [out](https://example.com/x)' })] });
    assert.match(s.words(), /not opened: https:\/\/example\.com\/x/);
    s.session.followInAnalysis({ kind: 'heading', address: '#goal' });
    assert.equal(s.focus(), 'text-goal');
    s.session.followInAnalysis({ kind: 'heading', address: '#%zz' });
    assert.equal(s.status(), 'analysis.no-heading');
  });

  test('a text that cannot be laid out, and an empty one', async () => {
    assert.match((await page({ texts: [' \n'] })).words(), /The file is there, but it is empty/);
    const s = await page({ texts: [Array.from({ length: 4000 }, (_, i) => `- a **b** c${i}`).join('\n')] });
    assert.match(s.words(), /cannot be corrected here[\s\S]*This is the text as it is written in the file/);
  });
});

describe('correcting', () => {
  test('a paragraph is changed with before and after in sight, kept, and saved as a version', async () => {
    const s = await page({ texts: [TWO] });
    await s.press('correct-analysis');
    assert.equal(s.focus(), 'analysis-correcting');
    assert.ok(s.byId('save-analysis').props.disabled);
    await s.press('analysis-piece-risks-1-open');
    assert.equal(s.focus(), 'analysis-piece-risks-1');
    assert.ok(s.byId('keep-piece').props.disabled);
    s.type('analysis-piece-risks-1', 'Two, better.');
    assert.match(s.words(), /Two\.[\s\S]*Two, better\./);
    await s.press('keep-piece');
    assert.equal(s.focus(), 'analysis-part-risks');
    assert.match(s.words(), /Your text[\s\S]*Parts that you changed: 1\.[\s\S]*Only you see it\./);
    await s.press('save-analysis');
    assert.deepEqual([s.status(), s.session.getState().analysis.data.number, s.session.getState().analysisEdit], ['analysis.saved', 2, null]);
    assert.match(s.words(), /Two, better\./);
  });

  test('what is typed is saved by itself within two seconds, and is there again after the window was lost', async () => {
    const s = await page({ texts: [TWO] });
    await s.press('correct-analysis');
    await s.press('analysis-piece-risks-0-open');
    s.type('analysis-piece-risks-0', 'One, hal');
    assert.equal(s.session.isUnsaved(), true);
    const from = Date.now();
    await until(() => !s.session.isUnsaved());
    assert.ok(Date.now() - from < 2000);
    const again = await page({ texts: [TWO], store: s.store });
    assert.match(again.words(), /You have corrections that are not in a version yet\./);
    await again.press('correct-analysis');
    assert.deepEqual([again.byId('analysis-piece-risks-0').props.value, again.focus()], ['One, hal', 'analysis-part-risks']);
    assert.match(again.words(), /Everything is as you left it\./);
    await again.press('leave-piece');
    assert.match(again.words(), /There is nothing of yours to save yet\./);
  });

  test('when it cannot be saved the page says so, keeps the words, and does not let go of them', async () => {
    const s = await page({ texts: [TWO] });
    await s.press('correct-analysis');
    await s.press('analysis-piece-risks-0-open');
    s.fill(true);
    s.type('analysis-piece-risks-0', 'Mine');
    await until(() => s.byId('analysis-lost'));
    assert.match(s.words(), /What you are writing is not being saved\.[\s\S]*do not close it/);
    assert.equal(s.session.isUnsaved(), true);
    await s.press('leave-correcting');
    assert.equal(s.byId('analysis-piece-risks-0').props.value, 'Mine');
    s.fill(false);
    await s.press('save-piece');
    assert.deepEqual([s.byId('analysis-lost'), s.session.isUnsaved()], [undefined, false]);
  });

  test('opening another task loses nothing: it is saved first, and when it cannot be, it stays', async () => {
    const s = await page({ texts: [TWO] });
    const { id } = s.session.getState().analysis;
    await s.press('correct-analysis');
    await s.press('analysis-piece-risks-0-open');
    s.type('analysis-piece-risks-0', 'Quick');
    await s.session.readAnalysis('github:example/orders#71');
    assert.equal(s.session.getState().analysisEdit, null);
    await s.session.readAnalysis(id);
    await s.press('correct-analysis');
    assert.equal(s.byId('analysis-piece-risks-0').props.value, 'Quick');
    s.fill(true);
    s.type('analysis-piece-risks-0', 'Quick one');
    await s.session.readAnalysis('github:example/orders#71');
    assert.equal(s.session.isUnsaved(), true);
    await s.session.correctAnalysis();
    assert.deepEqual([s.status(), s.session.getState().analysisEdit.id], ['error.draft-not-written', id], 'and another correction does not take its place');
    await s.session.readAnalysis(id);
    assert.equal(s.byId('analysis-piece-risks-0').props.value, 'Quick one');
    s.fill(false);
    await s.press('save-piece');
  });

  test('a paragraph without words is deleted only after a yes, and what breaks the document says why', async () => {
    const no = await page({ texts: [TWO], agreed: false });
    await no.press('correct-analysis');
    await no.press('analysis-piece-risks-0-open');
    no.type('analysis-piece-risks-0', '');
    assert.match(no.words(), /Delete the paragraph…/);
    await no.press('keep-piece');
    assert.equal(no.byId('analysis-piece-risks-0').props.value, '', 'the field is still open');
    no.type('analysis-piece-risks-0', '## Goal');
    await no.press('keep-piece');
    assert.equal(no.status(), 'error.analysis-breaks-parts');
  });

  test('a version that arrived shows both texts, and the person says which one stays', async () => {
    const s = await page({ texts: [TWO] });
    await s.press('correct-analysis');
    await s.press('analysis-piece-risks-1-open');
    s.type('analysis-piece-risks-1', 'Mine.');
    await s.press('keep-piece');
    s.branch.add(whole({ risks: 'One.\n\nTheirs.', estimate: 'Longer.' }));
    await s.press('save-analysis');
    assert.match(s.words(), /The version was not saved\. Your text is still here\.[\s\S]*Somebody saved another version/);
    await s.press('leave-correcting');
    await s.press('correct-analysis');
    assert.match(s.words(), /Luca Conti saved version 2[\s\S]*It changes: Estimate\.[\s\S]*The text of Luca Conti[\s\S]*Theirs\.[\s\S]*Your text[\s\S]*Mine\./);
    assert.ok(s.byId('join-analysis').props.disabled && s.byId('save-analysis').props.disabled);
    s.session.chooseText('risks', 'mine');
    await s.press('join-analysis');
    await s.press('save-analysis');
    assert.equal(s.status(), 'analysis.saved');
    assert.match(s.words(), /Longer\./);
  });

  test('a part goes back as it was, and all of it can be thrown away', async () => {
    const s = await page({ texts: [TWO], language: 'it' });
    await s.press('correct-analysis');
    for (const [undo, isOpen] of [['analysis-back-risks', true], ['discard-analysis', false]]) {
      await s.press('analysis-piece-risks-0-open');
      s.type('analysis-piece-risks-0', 'Altro.');
      await s.press('keep-piece');
      await s.press(undo);
      assert.equal(s.session.getState().analysisEdit !== null, isOpen);
      assert.doesNotMatch(s.words(), /Altro\./);
    }
  });
});

describe('sending', () => {
  test('all that would be sent is shown, with marks for what is not seen, and only then it is sent', async () => {
    const s = await page();
    await s.press('prepare-analysis');
    assert.equal(s.focus(), 'analysis-send-title');
    assert.match(s.words(), /In example\/orders, with the account marta\.[\s\S]*The branch analysis\/70[\s\S]*Nothing[\s\S]*\+one\n-two/);
    assert.doesNotMatch(s.words(), /\u202E/);
    await s.press('send-analysis');
    assert.match(s.words(), /Sent\. The platform shows this version\./);
    await s.press('leave-sending');
    assert.equal(s.byId('analysis-send-title'), undefined);
  });

  test('a no, a refusal and what nobody knows each say what is true', async () => {
    const outcomes = [['refused', /The platform refused it/], ['not-sent', /It was not sent/], ['unknown', /Nobody knows whether it arrived/]];
    for (const [outcome, said] of outcomes) {
      const s = await page({ sent: { outcome, calls: [{ outcome, reason: 'no-network' }] } });
      await s.press('prepare-analysis');
      await s.press('send-analysis');
      assert.match(s.words(), said);
      assert.equal(s.byId('send-analysis'), undefined);
    }
    const kept = await page({ sent: { outcome: 'cancelled', calls: [] } });
    await kept.press('prepare-analysis');
    await kept.press('send-analysis');
    assert.ok(kept.byId('send-analysis'));
    const stopped = await page({ prepared: { state: 'no', reason: 'not-allowed', detail: 'branch-moved' } });
    await stopped.press('prepare-analysis');
    assert.match(stopped.words(), /This cannot be written\.\nThe branch is no longer where it was\./);
  });

  test('the analysis of a task that is only here has nothing to send', async () => {
    const s = await page({ local: true });
    assert.match(s.words(), /It is never sent\./);
    assert.equal(s.byId('prepare-analysis'), undefined);
  });
});

test('the two languages have the same texts', () => assert.deepEqual(Object.keys(analysisPart.words.en), Object.keys(analysisPart.words.it)));
