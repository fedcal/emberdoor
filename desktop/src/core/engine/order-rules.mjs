/** What has to be true of an order besides its form: in which folder a phase may work, and on which analysis. */
import { carriesKey } from '../tasks/github-write-paths.mjs';

/** They make or change the analysis. The other phases work on one that was approved. */
const OF_THE_ANALYSIS = Object.freeze(['draft', 'analysis', 'analysis-changes']);
/** The approval of the analysis cannot be asked for while there is none, or while it is being changed. */
export const needsApproval = (phase) => !OF_THE_ANALYSIS.includes(phase);
/** The branches of an analysis: `analysis/<key>` has its versions, and `analysis-work/<key>` is where the agents write it. */
const OF_AN_ANALYSIS = /^analysis(?:-work)?\/(.*)$/;
const keyOf = (taskId) => taskId.slice(taskId.indexOf('#') + 1);

/**
 * Whether the folder is a worktree of this task: never the main checkout, where the person works, and on a branch that
 * carries the key of the task. A draft can be asked for before there is a branch, so its worktree may be at a commit only.
 */
export function isPlaceOf({ taskId, phase }, place) {
  if (place === null || !place.isWorktree) return false;
  if (place.branch === null) return phase === 'draft';
  const ofAnalysis = OF_AN_ANALYSIS.exec(place.branch);
  // The app makes these two, so they have the key and nothing more, and no other phase works there.
  return ofAnalysis === null ? carriesKey(place.branch, taskId) : !needsApproval(phase) && ofAnalysis[1] === keyOf(taskId);
}

/** What is in the way of a start for this task in this folder: `running`, `may-still-run`, or null. A hold whose folder is not known could be in any. */
export function inTheWayOf(holds, { taskId, folder }) {
  const met = holds.filter((one) => one.taskId === taskId || one.folder === folder || one.folder === null);
  return met.find(({ state }) => state === 'may-still-run')?.state ?? met[0]?.state ?? null;
}

/**
 * The version of the analysis that a phase starts from: a number, `none`, or `not-known`. For a phase that needs an approval it
 * is the version that the approval is about.
 */
export function analysisBefore({ phase, approval }, facts) {
  if (needsApproval(phase)) return facts?.approvals?.find(({ file }) => file === approval)?.approval?.subject?.version ?? 'not-known';
  if (phase === 'draft') return 'none';
  if (!facts || facts.unread.includes('analysis')) return 'not-known';
  return facts.analysis === null ? 'none' : facts.analysis.version ?? 'not-known';
}
