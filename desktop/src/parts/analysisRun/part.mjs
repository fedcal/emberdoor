import { definePart } from '../../core/part.mjs';
import { PROPOSED } from '../../core/engine/analysis-run.mjs';
import words from './words.mjs';

const FORM = Object.freeze({ depth: PROPOSED, choices: Object.freeze({}), note: '', limit: '' });
/** `not-closed`: it is over, and the app could not write that down. Nothing new starts until it can. */
const STILL = ['going', 'finishing', 'not-known', 'not-closed'];

const requestOf = (kit) => { const { project, analysisRun } = kit.get(); return { project: project.path, id: analysisRun.id }; };
/** Changes what is kept of the open task, unless another one was opened meanwhile. */
function put(kit, id, more) {
  const { analysisRun } = kit.get();
  if (analysisRun?.id === id) kit.change({ analysisRun: { ...analysisRun, ...more } });
}

/** What there is to read is counted only where something can start: it takes a moment. */
async function look(kit, id) {
  put(kit, id, { ask: null, askError: null });
  const reply = await kit.request('analysisRun.ask', requestOf(kit));
  put(kit, id, reply.ok ? { ask: reply.data } : { askError: reply.error });
}

async function load(kit, id, { anew = false } = {}) {
  if (!kit.get().project) return;
  if (kit.get().analysisRun?.id !== id) kit.change({ analysisRun: { id, state: 'reading', ask: null, askError: null, form: FORM, refused: null } });
  const reply = await kit.request('analysisRun.read', requestOf(kit));
  if (kit.get().analysisRun?.id !== id) return;
  // Without an answer the last thing that was known stays, and the page says that it is old.
  put(kit, id, reply.ok ? { ...reply.data, state: 'read' } : { state: 'failed', error: reply.error });
  const { run, ask } = kit.get().analysisRun;
  if (reply.ok && !STILL.includes(run?.state) && (anew || ask === null)) await look(kit, id);
}

const limitOf = (text) => { const typed = text.trim().replace(',', '.'); return /^\d{1,6}(?:\.\d{1,2})?$/.test(typed) ? Number(typed) : null; };

const actions = (kit) => ({
  readAnalysisRun: (id) => load(kit, id, { anew: true }),
  limitOfRun: limitOf,
  changeRunForm(more) { const { id, form } = kit.get().analysisRun; put(kit, id, { form: { ...form, ...more }, refused: null }); },
  startAnalysis() {
    const { id, form } = kit.get().analysisRun;
    return kit.act('analysisRun.start', { ...requestOf(kit), ...form, limit: limitOf(form.limit) }, async ({ outcome, ...why }) => {
      if (outcome !== 'started') { put(kit, id, { refused: outcome === 'declined' ? null : { outcome, ...why } }); kit.say(`analysisRun.said.${outcome}`); return; }
      put(kit, id, { form: FORM, refused: null });
      await load(kit, id);
      kit.say('analysisRun.said.started');
      kit.moveTo('panel-analysisRun');
    }, 'analysisRun.starting');
  },
  /** The end that could not be written down, or the document that a closed app has left. */
  saveTeamDocument: () => kit.act('analysisRun.save', requestOf(kit), async ({ outcome }) => {
    await load(kit, kit.get().analysisRun.id, { anew: true });
    kit.say(outcome === 'saved' ? 'analysisRun.said.saved' : outcome === 'not-known' ? 'analysisRun.said.still-held' : 'analysisRun.said.not-saved');
    kit.moveTo('panel-analysisRun');
  }, 'analysisRun.saving'),
  stopAnalysis: () => kit.act('analysisRun.stop', { ...requestOf(kit), runId: kit.get().analysisRun.run.runId }, ({ outcome }) => kit.say(outcome === 'not-known' ? 'analysisRun.said.no-answer' : 'analysisRun.said.stopped'), 'analysisRun.stopping'),
  answerAnalysis: (question, reply) => kit.act('analysisRun.answer', { ...requestOf(kit), question, reply }, async ({ outcome }) => {
    kit.say(`analysisRun.answered.${outcome}`);
    await load(kit, kit.get().analysisRun.id);
    kit.moveTo('panel-analysisRun');
  }, 'analysisRun.answering', `analysisRun.answer ${question}`),
});

/** The analysis made by the team: asked for (E-11), and followed (E-12). */
export default definePart({
  id: 'analysisRun', place: 'task', panel: { steps: ['to-do', 'in-analysis'], order: 15 }, words, screen: () => import('./screen.jsx'),
  commands: ['analysisRun.read', 'analysisRun.ask', 'analysisRun.start', 'analysisRun.save', 'analysisRun.stop', 'analysisRun.answer'],
  quiet: ['analysisRun.read', 'analysisRun.ask'],
  perProject: { analysisRun: null },
  onNews: { analysisRun: (kit) => { const { analysisRun } = kit.get(); return analysisRun ? load(kit, analysisRun.id) : undefined; } },
  actions,
});
