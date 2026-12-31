/** Mounts the page where an analysis is written by hand, and the panel and task around it, with the real commands, and says what is read and pressed there. */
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
import { TEXTS } from '../../src/locales/index.mjs';
import analysisPart from '../../src/parts/analysis/part.mjs';
import writePart from '../../src/parts/analysisWrite/part.mjs';
import documentsPart from '../../src/parts/documents/part.mjs';
import taskPart from '../../src/parts/task/part.mjs';
import { ANSWERS } from '../allowed/index.mjs';
import { desk, FOLDER } from './analysis-desk.mjs';

export const at = (name) => fileURLToPath(new URL(name, import.meta.url));
let directory;
let ui;
before(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'analysis-write-'));
  const input = path.join(directory, 'entry.jsx');
  await writeFile(input, `export { default as Panel } from ${JSON.stringify(at('../../src/parts/analysis/screen.jsx'))};
export { default as Page } from ${JSON.stringify(at('../../src/parts/analysisWrite/screen.jsx'))};
export { default as Task } from ${JSON.stringify(at('../../src/parts/task/screen.jsx'))};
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
  const texts = { ...TEXTS[language], ...documentsPart.words[language], ...taskPart.words[language], ...analysisPart.words[language], ...writePart.words[language] };
  if (!Object.hasOwn(texts, key)) throw new Error(`no text: ${key}`);
  const said = texts[key].replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all));
  if (/\{\w+\}/.test(said)) throw new Error(`${key} was not given ${/\{\w+\}/.exec(said)[0]}`);
  return said;
};

export async function open({ language = 'en', tab, inPanel = false, step = null, parts = [taskPart, analysisPart, writePart], ...more } = {}) {
  const d = desk({ language, ...more });
  const requests = [];
  const ask = async (command, input) => {
    if (command === 'app.state') return { ok: true, data: { settings: defaultPreferences(language), person: 'marta', version: '1', project: { name: 'orders', path: FOLDER } } };
    if (command === 'task.read') return { ok: true, data: step ? { ...ANSWERS['task.read'], step } : { task: null } };
    requests.push(command);
    return d.ask(command, input);
  };
  const session = createSession({ ask, parts: [definePart({ id: 'app', commands: ['app.state'] }), taskPart, analysisPart, writePart] });
  await session.start();
  await session.openTask(d.id);
  await session.readAnalysis(d.id);
  const look = ui.lookFor({ dark: false, width: 1280, settings: { density: 'comfortable' }, less: { motion: false } });
  const platform = { semantics: (given) => given, Radio: 'Radio', Select: 'Select', Icon: 'Icon', monospace: 'monospace', focus() {} };
  const value = { ...look, platform, parts, screens: {}, t: speak(language), session, get state() { return session.getState(); } };
  const draw = (Screen, props) => {
    const screen = ui.mount(Screen, props, value);
    const byId = (id) => screen.find((node) => node.props?.id === id)[0];
    const words = () => {
      const ids = screen.find((node) => node.props?.id).map((node) => node.props.id);
      assert.equal(new Set(ids).size, ids.length, `an id that is there twice: ${ids.filter((id, i) => ids.indexOf(id) !== i)}`);
      return screen.find((node) => node.text !== undefined).map(({ text }) => text).join('\n');
    };
    const press = async (id) => { assert.ok(byId(id), `no ${id}`); assert.ok(!byId(id).props.disabled, `${id} cannot be pressed`); await byId(id).props.onPress(); };
    return { byId, words, press, type: (id, text) => { assert.ok(byId(id), `no ${id}`); byId(id).props.onChangeText(text); }, pick: (id) => byId(id).props.onPick(), value: (id) => byId(id).props.value };
  };
  const panel = draw(ui.Panel, { taskId: d.id });
  if (!inPanel) { await session.writeAnalysis(tab); await session.show('analysisWrite'); }
  const page = draw(ui.Page, {});
  return { ...page, panel, task: () => draw(ui.Task, {}), d, session, requests, status: () => session.getState().status?.key, focus: () => session.getState().focus.id, settled: () => until(() => !session.isUnsaved()) };
}
export const until = async (is) => { for (let i = 0; i < 200 && !is(); i += 1) await new Promise((go) => { setTimeout(go, 20); }); assert.ok(is()); };
