/** The page of the list of the tasks, drawn for a test with a real session. Who imports it has the window built once, and thrown away at the end. */
import { after, before, test } from 'node:test';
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
import taskPart from '../../src/parts/task/part.mjs';
import tasksPart from '../../src/parts/tasks/part.mjs';
import allowed from '../allowed/tasks.mjs';

export const at = (name) => fileURLToPath(new URL(name, import.meta.url));
export const PROJECT = { name: 'orders', path: '/work/orders' };
export const READ = allowed.answers['tasks.read'];
export const NOTHING = { rows: [], broken: [], whole: true };
let directory;
let ui;

before(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'tasks-page-'));
  const input = path.join(directory, 'entry.jsx');
  await writeFile(input, `export { default as TasksScreen } from ${JSON.stringify(at('../../src/parts/tasks/screen.jsx'))};
export { lookFor } from ${JSON.stringify(at('../../src/ui/theme.mjs'))};
export { mount } from ${JSON.stringify(at('../native/mounted.mjs'))};`);
  // The kit has the frame of the page too, which is not drawn here: it needs these to be there, and calls none of them.
  const mounted = path.join(directory, 'mounted.mjs');
  await writeFile(mounted, `export * from ${JSON.stringify(at('../native/mounted.mjs'))};
export const [useEffect, useRef, useWindowDimensions] = ['useEffect', 'useRef', 'useWindowDimensions'].map((name) => () => { throw new Error(name); });`);
  const bundle = await rolldown({ input, platform: 'node', resolve: { alias: { 'react/jsx-runtime': mounted, react: mounted, 'react-native': mounted }, modules: [at('../../node_modules')] }, onLog: () => {} });
  await bundle.write({ file: path.join(directory, 'out.mjs'), format: 'esm', codeSplitting: false });
  await bundle.close();
  ui = await import(pathToFileURL(path.join(directory, 'out.mjs')).href);
});
after(() => rm(directory, { recursive: true, force: true }));

/** Strict: a key that is not there, or a place that nobody filled, is an error. */
const speak = (language) => (key, values = {}) => {
  const texts = { ...TEXTS[language], ...taskPart.words[language], ...tasksPart.words[language] };
  if (!Object.hasOwn(texts, key)) throw new Error(`no text: ${key}`);
  const said = texts[key].replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? all));
  if (/\{\w+\}/.test(said) && !/^\{app\}$/.test(texts[key])) throw new Error(`${key} was not given ${/\{\w+\}/.exec(said)[0]}`);
  return said;
};
export const otherPage = (id) => definePart({ id, place: 'page', from: 'tasks', screen: async () => ({}) });

/** The page with a real session. `answers` can be changed while it is open. */
export async function page({ answers = {}, language = 'en', more = [], project = PROJECT, state = {} } = {}) {
  const replies = { 'app.state': { settings: defaultPreferences(language), person: 'maria', version: '1', project }, 'tasks.read': READ, 'tasks.former': null, 'tasks.create': { key: 'LOCAL-t33333' }, 'task.read': { task: null }, ...answers };
  const asked = [];
  const ask = async (command, input) => { asked.push([command, input]); const reply = await replies[command]; return reply?.error ? { ok: false, error: reply.error } : { ok: true, data: reply }; };
  const news = {};
  const parts = [tasksPart, taskPart, ...more];
  const session = createSession({ ask, listen: (name, hear) => { news[name] = [...(news[name] ?? []), hear]; }, parts: [definePart({ id: 'app', commands: ['app.state'] }), ...parts] });
  await session.start();
  const look = ui.lookFor({ dark: false, width: 1280, settings: { density: 'comfortable' }, less: { motion: false } });
  const platform = { semantics: (given) => given, Radio: 'Radio', Select: 'Select', Icon: 'Icon', monospace: 'monospace', focus() {} };
  const value = { ...look, platform, t: speak(language), session, parts, get state() { return { example: false, ...session.getState(), ...state }; } };
  const screen = ui.mount(ui.TasksScreen, {}, value);
  const byId = (id) => screen.find((node) => node.props?.id === id)[0];
  const ids = screen.find((node) => node.props?.id).map((node) => node.props.id);
  assert.equal(new Set(ids).size, ids.length, `an id that is there twice: ${ids}`);
  const words = () => screen.find((node) => node.text !== undefined).map(({ text }) => text).join('\n');
  const button = (text) => screen.find((node) => node.type === 'Pressable' && node.children.some((child) => child.children?.some((one) => one.text === text)))[0];
  return { session, screen, asked, replies, news, byId, words, button, type: (id, text) => byId(id).props.onChangeText(text) };
}
export const primaries = ({ screen }) => ['open-first', 'import-tasks', 'create-task', 'save-task', 'to-tasks', 'read-tasks'].filter((id) => screen.find((node) => node.props?.id === id && JSON.stringify(node.props.style?.({})).includes(JSON.stringify(primaryLook()))).length > 0);
const primaryLook = () => ui.lookFor({ dark: false, width: 1280, settings: { density: 'comfortable' }, less: { motion: false } }).styles.primary;
