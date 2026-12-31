/**
 * What a phase has delivered (interface 3.5): looked at by the app itself, and never taken from what the program says of it.
 * A result counts when it is new since the start and when the handoff that comes with it names the run.
 * An analysis is read as the page of the approval reads it (core/tasks/analysis.mjs), and one that lacks a part is `invalid`.
 */
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { FORMER, PRODUCT } from '../../../core/identity.mjs';
import { fileIn, folderOf, readAnalysis } from '../../../core/tasks/analysis.mjs';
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

/** Whether the analysis of the task is among the files that were delivered, and has all its parts: 'passed', 'missing' or 'invalid'. */
async function analysisIn({ folder, taskId }, names) {
  const key = keyOf(taskId);
  const { state, path: file, language } = fileIn(key, await readdir(path.join(folder, folderOf(key))).catch((error) => { if (error.code === 'ENOENT') return []; throw error; }));
  if (state !== 'found' || !names.includes(file)) return 'missing';
  const read = readAnalysis(await readFile(path.join(folder, file)), { language });
  return read.ok && read.missing.length === 0 ? 'passed' : 'invalid';
}

export function createResults({ branch, readerFor }) {
  /**
   * Whether each artifact is another than before the start: a file of the branch, in it and not elsewhere, or for a phase that commits
   * one that it took away. That is said by git and not by the disk: the commit of the start has the file, and the one of now does not.
   */
  async function areNew(order, before, now, names) {
    const [was, is] = [new Map(before.files), new Map(now.files)];
    const isCommitted = COMMITS.includes(order.phase);
    const isAway = (name) => isCommitted && was.has(name) && !is.has(name);
    const there = names.filter((name) => !isAway(name));
    const inPlace = await Promise.all(there.map((name) => resolveInside(order.folder, path.join(order.folder, name))));
    if (!inPlace.every(Boolean) || !there.every((name) => is.has(name) && is.get(name) !== was.get(name))) return false;
    if (!isCommitted) return true;
    const [old, fresh] = await Promise.all([before.commit, now.commit].map((commit) => branch.contentsAt(order.folder, commit, names)));
    return names.every((name, i) => (isAway(name) ? old[i] !== null && fresh[i] === null : fresh[i] !== null && fresh[i] !== old[i]));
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
      return ANALYSES.includes(order.phase) ? analysisIn(order, names) : 'passed';
    },
    async branchNow(order) {
      const own = ANALYSES.includes(order.phase) ? [`${folderOf(keyOf(order.taskId))}/`] : [];
      const { head, commit, files } = await branch.stateOf(order.folder);
      // An analysis is committed too: then the commit is another, and only the files say what else has changed.
      return digestOf([head, own.length > 0 ? null : commit, files.filter(([name]) => ![...BESIDE, ...own].some((folder) => name.startsWith(folder)))]);
    },
  });
}
