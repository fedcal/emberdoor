/**
 * A clean check of this plugin, kept as a workpaper.v1 by the kernel. Node standard library only.
 *
 *   withPaper(report, { root, args, on })   the report, with the workpaper in it when --workpaper asked for one
 */
import { kernel, kernelProblem } from './kernel-live.mjs';

/** The options are known before the kernel is: without one, an option of ours is still not an unknown one. */
export const PAPER_FLAG = 'workpaper';
export const PAPER_OPTIONS = ['engagement', 'by', 'users'];
/** Beside the other files of this plugin, which a project may already keep out of git: a document can name clients. */
const HOME = { department: 'emberdoor-economics', folder: 'economics/papers' };

export function withPaper(report, at) {
  if (kernelProblem) { const { paper, ...rest } = report; return at.args[PAPER_FLAG] ? { ...rest, unmeasured: [...rest.unmeasured, kernelProblem] } : rest; }
  return kernel.withPaper(report, at, HOME);
}

export const cell = (s) => kernel.cell(s);
