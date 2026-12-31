/** Mounts the page of the answer to an analysis for its tests, with the real session, commands and service, and says what is read and pressed there. */
import { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rolldown } from 'rolldown';
import { CommandError } from '../../src/core/command-error.mjs';
import { definePart } from '../../src/core/part.mjs';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { createSession } from '../../src/core/session.mjs';
import { TEXTS } from '../../src/locales/index.mjs';
import analysisPart from '../../src/parts/analysis/part.mjs';
import { commands } from '../../src/parts/analysisApproval/computer.mjs';
import approvalPart from '../../src/parts/analysisApproval/part.mjs';
import approvalWords from '../../src/parts/analysisApproval/words.mjs';
import taskPart from '../../src/parts/task/part.mjs';
import { approvalsWorld } from './approvals.mjs';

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
export const speak = (language) => (key, values = {}) => {
  const texts = { ...TEXTS[language], ...taskPart.words[language], ...analysisPart.words[language], ...approvalWords[language] };
  if (!Object.hasOwn(texts, key)) throw new Error(`no text: ${key}`);
  const said = texts[key].replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all));
  if (/\{\w+\}/.test(said)) throw new Error(`${key} was not given ${/\{\w+\}/.exec(said)[0]}`);
  return said;
};

export async function page(world = approvalsWorld(), { language = 'en', isAsking = false } = {}) {
  const news = [];
  const project = { need: () => FOLDER, folder: () => FOLDER, seen: () => FOLDER, changing: (act) => act };
  const all = commands({ project, tasks: world.services(), tell: (name) => news.push(name) });
  const ask = async (command, input) => {
    if (command === 'app.state') return { ok: true, data: { settings: defaultPreferences(language), person: 'marta', version: '1', project: { name: 'orders', path: FOLDER } } };
    try { return { ok: true, data: structuredClone(await all[command](structuredClone(input))) }; } catch (error) { if (!(error instanceof CommandError)) throw error; return { ok: false, error: error.message }; }
  };
  const open = new Set();
  const counted = (...one) => { const answer = ask(...one); open.add(answer); answer.finally(() => open.delete(answer)); return answer; };
  /** The page is there before the platform has answered: this is when that answer is on it too. */
  const settled = async () => { do { await Promise.all(open); await new Promise((done) => { setImmediate(done); }); } while (open.size > 0); };
  const session = createSession({ ask: counted, listen: () => {}, parts: [definePart({ id: 'app', commands: ['app.state'] }), approvalPart] });
  await session.start();
  await session.readApproval(world.task.id);
  if (!isAsking) await settled();
  const platform = { semantics: (given) => given, Radio: 'Radio', Select: 'Select', Icon: 'Icon', monospace: 'monospace', focus() {} };
  const value = { ...ui.lookFor({ dark: false, width: 1280, settings: { density: 'comfortable' }, less: { motion: false } }), platform, t: speak(language), session, parts: [{ id: 'taskApprovers', place: 'page' }], get state() { return session.getState(); } };
  const screen = ui.mount(ui.Screen, { taskId: world.task.id }, value);
  const byId = (id) => screen.find((node) => node.props?.id === id)[0];
  const words = () => {
    const ids = screen.find((node) => node.props?.id).map((node) => node.props.id);
    assert.equal(new Set(ids).size, ids.length, `an id that is there twice: ${ids.filter((id, i) => ids.indexOf(id) !== i)}`);
    return screen.find((node) => node.text !== undefined).map(({ text }) => text).join('\n');
  };
  const press = async (id) => { assert.ok(byId(id), `no ${id}`); assert.ok(!byId(id).props.disabled, `${id} cannot be pressed`); await byId(id).props.onPress(); if (!isAsking) await settled(); };
  return { world, session, byId, words, press, news, settled, read: async () => { await session.readApproval(world.task.id); await settled(); }, type: (id, text) => byId(id).props.onChangeText(text), focus: () => session.getState().focus.id, status: () => session.getState().status?.key };
}
