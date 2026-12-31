/** The whole side of the engine as main.mjs makes it, and a person who presses the buttons of its dialogs. Nothing real is started. */
import { chmod, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as files from '../../src/computer/files.mjs';
import { spawnAlone } from '../../src/computer/run.mjs';
import { NAMES } from '../../src/core/identity.mjs';
import { translator } from '../../src/locales/index.mjs';
import { createAskToConfirm } from '../../src/main/confirm.mjs';
import { createEngineSide } from '../../src/main/engine.mjs';
import WORDS from '../../src/parts/engineCheck/words.mjs';
import { createHistory } from '../../src/services/tasks/history.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { first, result } from './claude-bench.mjs';
import { createProject } from './claude-project.mjs';

/** The texts of the app, with those of the engine also when its switch is off. */
const inWords = (language) => { const t = translator(language); return (key, values = {}) => (Object.hasOwn(WORDS[language], key) ? WORDS[language][key].replace(/\{(\w+)\}/g, (all, name) => String(values[name] ?? NAMES[name] ?? all)) : t(key, values)); };

/** The real dialog of the app with a window that is not there. `answers`: which button is pressed, one after the other; true is the second. */
export function person(answers, language = 'en') {
  const shown = [];
  const given = [...answers];
  const dialog = { async showMessageBox(_window, box) { shown.push(box); const next = given.shift(); return { response: await (typeof next === 'function' ? next() : next) ? 1 : 0 }; } };
  return { shown, askToConfirm: createAskToConfirm({ dialog, window: () => null, translate: () => inWords(language) }) };
}

const STAND_IN = fileURLToPath(new URL('./claude.mjs', import.meta.url));

/** The whole side as main.mjs makes it, on a real project, with a program that stands for Claude Code: the real one is never looked for. */
export async function wholeSide(t, answers, { facts = async () => null, latest = async () => 'ok', more = {}, work = [{ wait: 1_500 }, result(), { leave: true }] } = {}) {
  const project = await createProject(t);
  const [bin, scenario, data] = ['bin', 'scenario.json', 'data'].map((name) => path.join(project.home, name));
  await mkdir(bin);
  const claude = path.join(bin, 'claude');
  await writeFile(claude, `#!/bin/sh\n[ "$*" = "auth status" ]\n`);
  await chmod(claude, 0o755);
  await writeFile(scenario, JSON.stringify({ seen: path.join(project.home, 'seen.jsonl'), first: [first({ claude_code_version: process.versions.node, ...more })], work }));
  const machine = await project.describe();
  const isFile = async (file) => (path.basename(file).startsWith('claude') ? file === claude : files.isFile(file));
  const workbench = { describe: async () => ({ ...machine, searchPath: `${bin}${path.delimiter}${machine.searchPath}`, files: { ...files, isFile } }) };
  const { shown, askToConfirm } = person(answers);
  const { store } = createMemoryStore();
  const quits = [];
  const started = [];
  const side = await createEngineSide({
    electron: { app: { getPath: () => data } }, dataStore: store, workbench, about: { person: 'maria' }, askToConfirm, settings: { get: () => ({ language: 'en' }) }, onQuit: (act) => quits.push(act),
    tasks: { approvals: { latest }, facts: { read: facts }, history: createHistory({ dataStore: store }) },
  }, { start: (file, args, options) => { started.push(file); return spawnAlone(process.execPath, [STAND_IN, scenario, ...args], options); } });
  t.after(() => Promise.all(quits.map((quit) => quit())));
  const events = [];
  side.engine.subscribe((event) => events.push(event));
  return { ...project, ...side, shown, started, claude, events, quits };
}
