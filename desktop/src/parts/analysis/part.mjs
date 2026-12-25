import { definePart, joinOnce } from '../../core/part.mjs';
import { HALTS, LINE } from '../../core/tasks/steps.mjs';
import { correcting } from './correcting.mjs';
import ownWords from './words.mjs';
import writingWords from './writing-words.mjs';

const wordsIn = (language) => joinOnce('text', [ownWords[language], writingWords[language]]);
const words = { en: wordsIn('en'), it: wordsIn('it') };

/** The place of a heading in the window: the words of a document make its id, so it never is one of the app's own. */
export const placeOf = (id) => `text-${id}`;

/** What is on the page stays while it is read again; when it cannot be read, nothing old stays beside the reason. */
async function load(kit, id, version = null) {
  const { project, analysis, analysisEdit } = kit.get();
  if (!project) return;
  // Words that could not be saved stay, and are there again when their task is.
  if (analysis?.id !== id) kit.change({ analysis: { id, state: 'reading' }, analysisEdit: analysisEdit?.dirty ? analysisEdit : null, analysisSend: null });
  const reply = await kit.request('analysis.read', { project: project.path, id, version });
  const now = kit.get();
  if (now.project !== project || now.analysis?.id !== id) return;
  kit.change({ analysis: reply.ok ? { id, state: 'read', data: reply.data } : { id, state: 'failed', error: reply.error } });
}

/** Something about the task changed. An older version that is open stays open. */
async function again(kit) {
  const { analysis } = kit.get();
  if (!analysis || analysis.state === 'reading') return;
  const { number, last } = analysis.data ?? {};
  await load(kit, analysis.id, number < last ? number : null);
}

const actions = (kit) => {
  const corrections = correcting(kit, { reload: () => load(kit, kit.get().analysis.id) });
  const about = () => ({ project: kit.get().project?.path, id: kit.get().analysis?.id });
  return {
    async readAnalysis(id) { await corrections.savePiece(); await load(kit, id); },
    async showAnalysisVersion(number) { await load(kit, kit.get().analysis.id, number); kit.moveTo('analysis-version'); },
    /** Only a title of the same document can be followed: no address leaves this page. */
    followInAnalysis({ kind, address }) {
      const id = (() => { try { return decodeURIComponent(address.slice(1)); } catch { return address.slice(1); } })();
      const { page } = kit.get().analysis.data;
      if (kind === 'heading' && page.contents.some((one) => one.id === id)) kit.moveTo(placeOf(id));
      else kit.say('analysis.no-heading');
    },
    moveInAnalysis: (id) => kit.moveTo(placeOf(id)),
    prepareAnalysis: () => kit.act('analysis.prepare', about(), (answer) => { kit.change({ analysisSend: { answer, result: null } }); kit.moveTo('analysis-send-title'); }, 'analysis.preparing'),
    sendAnalysis: () => kit.act('analysis.send', { ...about(), preview: kit.get().analysisSend.answer.preview.id }, (result) => {
      // Not agreed: what was shown stays, and can be sent.
      kit.change({ analysisSend: { ...kit.get().analysisSend, result: result.outcome === 'cancelled' ? null : result } });
    }, 'analysis.sending'),
    leaveSending() { kit.change({ analysisSend: null }); kit.moveTo('panel-analysis'); },
    ...corrections,
  };
};

/**
 * The analysis of the open task: read as a document (E-13), and corrected by hand, paragraph by paragraph (E-14). `analysis` is
 * `{ id, state: 'reading' | 'read' | 'failed', data, error }`, `analysisSend` the write that is being looked at.
 */
export default definePart({
  id: 'analysis', place: 'task', panel: { steps: [...LINE, ...HALTS], order: 20 }, words, screen: () => import('./screen.jsx'),
  commands: ['analysis.read', 'analysis.edit', 'analysis.form', 'analysis.fill', 'analysis.type', 'analysis.keep', 'analysis.back', 'analysis.join', 'analysis.discard', 'analysis.save', 'analysis.prepare', 'analysis.send'],
  quiet: ['analysis.read', 'analysis.form', 'analysis.fill', 'analysis.type'],
  perProject: { analysis: null, analysisEdit: null, analysisSend: null },
  /** For half a second after a letter, and for as long as it cannot be saved. */
  unsaved: ({ analysisEdit }) => Boolean(analysisEdit?.dirty),
  onNews: { task: again },
  actions,
});
