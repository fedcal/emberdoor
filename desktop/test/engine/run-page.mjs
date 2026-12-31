/** A panel of the page of a task as a person has it, for the tests: the answers are made by the real commands of the part. No browser. */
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

const at = (name) => fileURLToPath(new URL(name, import.meta.url));
export const FOLDER = '/work/orders';

/** The screen of the part `id`, made once for a test file. */
export async function bundled(id) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'run-page-'));
  const [input, mounted] = [path.join(directory, 'entry.jsx'), path.join(directory, 'mounted.mjs')];
  await writeFile(input, `export { default as Screen } from ${JSON.stringify(at(`../../src/parts/${id}/screen.jsx`))};
export { lookFor } from ${JSON.stringify(at('../../src/ui/theme.mjs'))};
export { mount } from ${JSON.stringify(at('../native/mounted.mjs'))};`);
  await writeFile(mounted, `export * from ${JSON.stringify(at('../native/mounted.mjs'))};
export const useEffect = () => {};
export const useMemo = (make) => make();
export const memo = (one) => one;
export const useWindowDimensions = () => ({ width: 1280, height: 800 });`);
  const bundle = await rolldown({ input, platform: 'node', resolve: { alias: { 'react/jsx-runtime': mounted, react: mounted, 'react-native': mounted }, modules: [at('../../node_modules')] }, onLog: () => {} });
  await bundle.write({ file: path.join(directory, 'out.mjs'), format: 'esm', codeSplitting: false });
  await bundle.close();
  return { ui: await import(pathToFileURL(path.join(directory, 'out.mjs')).href), remove: () => rm(directory, { recursive: true, force: true }) };
}

/** Strict: a text that is not there, or a place in it that nobody filled, is an error. */
const speak = (language, words) => (key, values = {}) => {
  const texts = { ...TEXTS[language], ...words[language] };
  if (!Object.hasOwn(texts, key)) throw new Error(`no text: ${key}`);
  const said = texts[key].replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all));
  assert.doesNotMatch(said, /\{(?!app|product|plugin|command|folder)\w+\}|\bundefined\b|\bnull\b/, key);
  return said;
};

/** `all` are the commands, `others` the parts that the screen can lead to. `open` is told to read the task. */
export async function panel({ ui, part, all, taskId, language = 'en', others = [], open }) {
  const news = [];
  const ask = async (command, input) => {
    if (command === 'app.state') return { ok: true, data: { settings: defaultPreferences(language), person: 'marta', version: '1', project: { name: 'orders', path: FOLDER } } };
    try { return { ok: true, data: await all[command](structuredClone(input)) }; } catch (error) { if (!(error instanceof CommandError)) throw error; return { ok: false, error: error.message }; }
  };
  const shown = [];
  const pages = others.map((id) => definePart({ id, place: 'page', from: 'tasks', screen: async () => ({}), actions: () => (id === 'talk' ? {} : {}) }));
  const session = createSession({ ask, listen: (name, hear) => news.push([name, hear]), parts: [definePart({ id: 'app', commands: ['app.state'] }), part, ...pages] });
  await session.start();
  await open(session, taskId);
  const look = ui.lookFor({ dark: false, width: 1280, settings: { density: 'comfortable' }, less: { motion: false } });
  const platform = { semantics: (given) => given, Radio: 'Radio', Select: 'Select', Icon: 'Icon', monospace: 'monospace', focus() {} };
  const value = { ...look, platform, parts: [part, ...pages], t: speak(language, part.words), session: { ...session, show: async (id) => { shown.push(id); } }, get state() { return session.getState(); } };
  const screen = ui.mount(ui.Screen, { taskId }, value);
  const byId = (id) => screen.find((node) => node.props?.id === id)[0];
  const words = () => {
    const ids = screen.find((node) => node.props?.id).map((node) => node.props.id);
    assert.equal(new Set(ids).size, ids.length, `an id that is there twice: ${ids.filter((id, i) => ids.indexOf(id) !== i)}`);
    return screen.find((node) => node.text !== undefined).map(({ text }) => text).join('\n');
  };
  return {
    session, byId, words, shown,
    /** As the computer's side tells the window that something is another. */
    tell: async (name) => { for (const [one, hear] of news) if (one === name) await hear(); },
    press: async (id) => { assert.ok(byId(id), `no ${id}`); assert.ok(!byId(id).props.disabled, `${id} cannot be pressed`); await byId(id).props.onPress(); },
    type: (id, text) => byId(id).props.onChangeText(text),
    pick: (id) => { assert.ok(byId(id), `no ${id}`); byId(id).props.onPick(); },
    status: () => session.getState().status?.key, focus: () => session.getState().focus?.id,
  };
}
