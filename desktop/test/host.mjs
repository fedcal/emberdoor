import * as noEngine from '../src/core/no-engine.mjs';
import { readDelivery } from '../src/core/delivery-file.mjs';
import { PRODUCT } from '../src/core/identity.mjs';
import { createMemoryStore } from './memory-store.mjs';

/** The services of the tasks, which a part may take when it is put together. Nothing in them does anything: a test that uses one gives its own. */
const NO_TASKS = new Proxy(() => NO_TASKS, { get: (_, name) => (name === 'then' || typeof name === 'symbol' ? undefined : NO_TASKS) });

/**
 * What a part's computer.mjs is given in a test, where nothing is real: every name that main.mjs gives is
 * here, so a new part needs no change in the tests of the others. `more` replaces what a test looks at.
 */
export const testHost = (more = {}) => ({
  ...noEngine,
  tasks: NO_TASKS, jiraSeen: { asking: () => () => {}, of: async () => ({ last: null, answeredAt: null }), clear: async () => {} }, copyText: () => {}, electron: {}, dataStore: createMemoryStore().store, source: '/app', checking: false, translate: () => (key) => key,
  window: () => null, tell: () => {}, onQuit: () => {}, onClosed: () => {}, isWorking: () => false,
  about: { version: '0.0.0', person: 'maria' }, recovery: { takeNews: () => false }, ending: null, guides: null, contributors: null, notices: null,
  settings: { get: () => ({ language: 'it', theme: 'system' }), change: async (c) => c }, onSettings: () => {},
  appWindow: { read: () => ({ zoom: 100 }), change: (request) => (request?.zoom === 125 ? { zoom: 125 } : null) },
  delivery: { read: async () => readDelivery(null), text: async () => null },
  writer: { read: async () => ({ text: null, problem: null, folder: PRODUCT.folder, other: null }), write: async () => 'changed' }, askToWrite: async () => false, askToConfirm: async () => false, issueWords: () => ({ conditions: 'It is done when', partOf: null }), env: {},
  workbench: { inspect: async (p) => p, doctor: async (p) => p, checkDelivery: async () => ({ verdict: 'not-checked', reason: 'no-check', count: 0 }) },
  connections: { check: async () => null },
  remote: { read: async () => ({ state: 'no-program' }) },
  plugins: { read: async () => ({ state: 'unknown', reason: 'no-claude' }) },
  log: { read: async () => [], clear: async () => {} },
  openClaude: async () => ({ outcome: 'opened' }), openPage: async () => {}, showFile: () => {}, chooseFolder: async () => null,
  ...more,
});

/** The same for `assemble`, which joins the engine itself (src/main/wiring.mjs), and the tasks: it is given neither. */
export function hostToAssemble(more) {
  const { engine, runs, tasks, jiraSeen, ...host } = testHost(more);
  return host;
}
