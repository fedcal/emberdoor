/**
 * What a phase has delivered (interface 3.5): looked at by the app itself, and never taken from what the program says of it.
 * A result counts when it is new since the start and when the handoff that comes with it names the run.
 *
 * What is not judged here: whether the document of an analysis has all its parts. Its reader is slice T7, which gives
 * `checkDocument`; until then no analysis is `invalid`.
 */
import { createHash } from 'node:crypto';
import path from 'node:path';
import { FORMER, PRODUCT } from '../../../core/identity.mjs';
import { resolveInside } from '../../files.mjs';
import { keyOf } from './options.mjs';

const ANALYSES = Object.freeze(['analysis', 'analysis-changes']);
/** Their result is a commit. That of an analysis is a document, committed or not. All others deliver the handoff itself. */
const COMMITS = Object.freeze(['tests', 'code', 'documents', 'changes']);
/** What the plugins write beside the work: a handoff of a phase that may change nothing is no change of the branch. */
const BESIDE = [PRODUCT.folder, FORMER.folder].flatMap((folder) => ['blackboard', 'metrics', 'scratch'].map((name) => `${folder}/${name}/`));

const digestOf = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const tidy = (file) => path.posix.normalize(file.replaceAll('\\', '/'));

/** The last valid one of the new handoffs that names the run, or null. It fails when a later one could be another and nobody can read it. */
function resultIn(handoffs, before, runId) {
  const fresh = handoffs.filter(({ file }) => !before.includes(file));
  const at = fresh.findLastIndex(({ valid, handoff }) => valid && handoff.run === runId);
  if (fresh.slice(at + 1).some(({ readable }) => !readable)) throw new Error('a new handoff cannot be read');
  return at < 0 ? null : fresh[at].handoff;
}

export function createResults({ branch, readerFor, checkDocument = null }) {
  /** Whether each artifact is a file of the branch, in it and not elsewhere, and another than before the start. */
  async function areNew(order, before, now, names) {
    const [was, is] = [new Map(before.files), new Map(now.files)];
    const inPlace = await Promise.all(names.map((name) => resolveInside(order.folder, path.join(order.folder, name))));
    if (!inPlace.every(Boolean) || !names.every((name) => is.has(name) && is.get(name) !== was.get(name))) return false;
    if (!COMMITS.includes(order.phase)) return true;
    const [old, fresh] = await Promise.all([before.commit, now.commit].map((commit) => branch.contentsAt(order.folder, commit, names)));
    return fresh.every((id, i) => id !== null && id !== old[i]);
  }

  return Object.freeze({
    /** The two sides are kept whole: what a file was before the start is needed at the end. */
    async resultsNow(order) {
      const [{ commit, files }, handoffs] = await Promise.all([branch.stateOf(order.folder), readerFor(order.folder)(order.taskId)]);
      return JSON.stringify({ commit, files, handoffs: handoffs.map((one) => [one.file, digestOf(one)]) });
    },
    async delivered(order, text, runId) {
      const before = JSON.parse(text);
      const result = resultIn(await readerFor(order.folder)(order.taskId), before.handoffs.map(([file]) => file), runId);
      // One whose sender says that it is still working has delivered nothing yet.
      if (result === null || result.status === 'in-progress') return 'missing';
      if (result.status === 'blocked') return 'blocked';
      if (!COMMITS.includes(order.phase) && !ANALYSES.includes(order.phase)) return 'passed';
      const names = result.artifacts.map((one) => tidy(one.path));
      if (!await areNew(order, before, await branch.stateOf(order.folder), names)) return 'missing';
      return ANALYSES.includes(order.phase) && checkDocument !== null && !await checkDocument(order, names) ? 'invalid' : 'passed';
    },
    async branchNow(order) {
      const own = ANALYSES.includes(order.phase) ? [`docs/tasks/${keyOf(order.taskId)}/`] : [];
      const { head, commit, files } = await branch.stateOf(order.folder);
      // An analysis is committed too: then the commit is another, and only the files say what else has changed.
      return digestOf([head, own.length > 0 ? null : commit, files.filter(([name]) => ![...BESIDE, ...own].some((folder) => name.startsWith(folder)))]);
    },
  });
}
