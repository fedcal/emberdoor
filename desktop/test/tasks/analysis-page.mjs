/** The pages of the analysis as a person has them, for the tests: the answers are made by the real commands, on versions in memory. */
import { after, before } from 'node:test';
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
import { whole } from './analysis-text.mjs';
import { taskFrom } from './platform.mjs';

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
function branchOf(texts, { openIn = null, ...more }) {
  let versions = [];
  /** What git answers from now on, whatever is there. */
  let instead = null;
  const add = (text, by = 'Luca Conti') => { const number = versions.length + 1; versions = [...versions, { number, commit: String(number).repeat(40), by, at: '2026-12-25T10:00:00Z', text }]; return versions.at(-1).commit; };
  texts.forEach((text) => add(text));
  return {
    add,
    answer: (state) => { instead = state && { state }; },
    read: async () => instead ?? (versions.length === 0 ? { ...more, state: 'absent' } : { state: 'found', language: 'en', path: 'docs/tasks/70/analysis.md', commit: versions.at(-1).commit, text: versions.at(-1).text, versions, relation: 'only-here', isMerged: false, unsent: versions.map(({ commit }) => commit), there: null, start: 'a'.repeat(40), ...more }),
    author: async () => ({ name: 'Marta Riva', email: 'marta@example.invalid' }),
    save: async (_, { text, seen }) => (openIn ? { ok: false, detail: 'branch-in-use', folder: openIn } : (versions.at(-1)?.commit ?? null) === seen ? { ok: true, commit: add(text, 'Marta Riva') } : { ok: false, detail: 'other-version' }),
    sent: async () => true,
  };
}

const PREVIEW = { state: 'ready', preview: { id: 'p', account: 'marta', change: { place: 'example/orders', target: 'analysis/70' }, calls: [{ what: 'commit', before: null, after: '1'.repeat(40), more: [{ name: 'message', value: 'Analysis\u202E of 70' }, { name: 'files', value: '+one\n-two' }] }] } };

export async function page({ texts = [whole()], language = 'en', local = false, found = {}, agreed = true, store = createMemoryStore().store, sent = { outcome: 'done', calls: [{ outcome: 'done', after: '1'.repeat(40) }] }, prepared = PREVIEW } = {}) {
  const task = taskFrom(local ? { provider: 'local', place: '', sourceId: 'LOCAL-t7kq2m' } : {});
  const project = { folder: () => FOLDER, need: () => FOLDER, seen: () => FOLDER, changing: (act) => act };
  const branch = branchOf(texts, found);
  const news = [];
  let isFull = false;
  /** What happens while the answer to a command is on its way. */
  let meanwhile = {};
  const kept = createDrafts({ dataStore: store, project });
  const drafts = { ...kept, save: async (...given) => { if (isFull) throw new CommandError('draft-not-written'); return kept.save(...given); } };
  const tasks = { store: { read: async () => task }, drafts, facts: { give() {}, read: async () => ({ taskNow: `sha256:${'0'.repeat(64)}` }) }, writes: { prepare: async () => prepared, send: async () => sent } };
  const all = commands({ project, tasks, delivery: { read: async () => ({ state: 'found', repository: 'example/orders' }) }, tell: () => {}, askToConfirm: async () => agreed }, { branch });
  const ask = async (command, input) => {
    if (command === 'app.state') return { ok: true, data: { settings: defaultPreferences(language), person: 'marta', version: '1', project: { name: 'orders', path: FOLDER } } };
    const reply = await answer(command, input);
    const { [command]: work = () => {}, ...others } = meanwhile;
    meanwhile = others;
    await work();
    return reply;
  };
  const answer = async (command, input) => { try { return { ok: true, data: await all[command](structuredClone(input)) }; } catch (error) { if (!(error instanceof CommandError)) throw error; return { ok: false, error: error.message }; } };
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
  return { session, branch, byId, words, store, news, fill: (full) => { isFull = full; }, during: (command, work) => { meanwhile = { ...meanwhile, [command]: work }; }, press: async (id) => { assert.ok(byId(id), `no ${id}`); assert.ok(!byId(id).props.disabled, `${id} cannot be pressed`); await byId(id).props.onPress(); }, type: (id, text) => byId(id).props.onChangeText(text), focus: () => session.getState().focus.id, status: () => session.getState().status?.key };
}
export const TWO = whole({ risks: 'One.\n\nTwo.' });
export const until = async (is) => { for (let i = 0; i < 200 && !is(); i += 1) await new Promise((go) => { setTimeout(go, 20); }); assert.ok(is()); };
