/** The real commands of the analysis on a branch and a disk in memory, for the tests of an analysis written by hand. */
import { CommandError } from '../../src/core/command-error.mjs';
import { commands } from '../../src/parts/analysis/computer.mjs';
import { createDrafts } from '../../src/services/tasks/drafts.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { taskFrom } from './platform.mjs';

export const FOLDER = '/work/orders';
const FILES = { en: 'analysis.md', it: 'analisi.md' };

/** Each version is a commit with a number for a name. `state` is what git answers instead of what is there. */
function branchOf(texts, language) {
  let versions = [];
  let state = null;
  let isBusy = false;
  const add = (text, by = 'Luca Conti') => { const number = versions.length + 1; versions = [...versions, { number, commit: String(number).repeat(40), by, at: '2026-12-25T10:00:00Z', text }]; return versions.at(-1).commit; };
  texts.forEach((text) => add(text));
  const found = () => ({ state: 'found', language, path: `docs/tasks/70/${FILES[language]}`, commit: versions.at(-1).commit, text: versions.at(-1).text, versions, relation: 'only-here', isMerged: false, unsent: versions.map(({ commit }) => commit), there: null, start: 'a'.repeat(40) });
  return {
    add, answer: (one) => { state = one; }, busy: (is) => { isBusy = is; }, last: () => versions.at(-1)?.text ?? null, count: () => versions.length,
    read: async () => (state ? { state } : versions.length === 0 ? { state: 'absent' } : found()),
    author: async () => ({ name: 'Marta Riva', email: 'marta@example.invalid' }),
    async save(_, { text, seen, language: own }) {
      if (isBusy) return { ok: false, detail: 'branch-in-use', folder: '/work/orders-analysis' };
      if ((versions.at(-1)?.commit ?? null) !== seen) return { ok: false, detail: 'other-version' };
      language = own;
      return { ok: true, commit: add(text, 'Marta Riva') };
    },
    sent: async () => true,
  };
}

/** `conditions` are those of the platform. `ask` answers as the computer's side does; `must` gives the data, or fails the test. */
export function desk({ texts = [], language = 'en', conditions = null, local = false, store = createMemoryStore().store, title = 'Move a booking' } = {}) {
  let task = taskFrom({ title, ...(local && { provider: 'local', place: '', sourceId: 'LOCAL-t7kq2m' }), ...(conditions && { conditions }) });
  let isFull = false;
  let agreed = true;
  const asked = [];
  const project = { folder: () => FOLDER, need: () => FOLDER, seen: () => FOLDER, changing: (act) => act };
  const branch = branchOf(texts, language);
  const kept = createDrafts({ dataStore: store, project });
  const drafts = { ...kept, save: async (...given) => { if (isFull) throw new CommandError('draft-not-written'); return kept.save(...given); } };
  const tasks = { store: { read: async () => task }, drafts, facts: { give() {}, read: async () => ({ taskNow: `sha256:${'0'.repeat(64)}` }) }, writes: {} };
  const all = commands({ project, tasks, delivery: { read: async () => ({ state: 'found', repository: 'example/orders' }) }, tell: () => {}, askToConfirm: async (question) => { asked.push(question.title[0]); return agreed; } }, { branch });
  const ask = async (command, input) => {
    try { return { ok: true, data: structuredClone(await all[command](structuredClone({ project: FOLDER, id: task.id, ...input }))) }; } catch (error) { if (!(error instanceof CommandError)) throw error; return { ok: false, error: error.message }; }
  };
  const must = async (command, input) => { const reply = await ask(command, input); if (!reply.ok) throw new Error(`${command}: ${reply.error}`); return reply.data; };
  return {
    ask, must, branch, store, asked, id: task.id, drafts: kept,
    full: (is) => { isFull = is; }, agree: (is) => { agreed = is; }, onPlatform: (texts) => { task = { ...task, fields: { ...task.fields, conditions: { read: texts } } }; },
    form: (own = language) => must('analysis.form', { language: own }),
    fill: (view, changes = {}, act = null) => must('analysis.fill', { stamp: view.stamp, changes: Object.entries(changes).map(([field, text]) => ({ field, text })), act }),
  };
}
