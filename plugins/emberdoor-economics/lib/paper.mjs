/**
 * A clean check, kept as a workpaper.v1. The kernel makes and keeps it. Node standard library only.
 *
 *   withPaper(report, { root, args, on })   the report, with the workpaper in it when --workpaper asked for one
 *
 * `report.paper` is a function that gives the specification. Without --workpaper it is dropped and nothing is written. A
 * check that found something, or could not measure, never becomes a workpaper: the answer says so.
 */
import { kernel, kernelProblem } from './kernel-live.mjs';

export const PAPER_FLAG = 'workpaper';
export const PAPER_OPTIONS = ['engagement', 'by', 'users'];
const DEPARTMENT = 'emberdoor-economics';
/** Beside the other files of this plugin, which a project may already keep out of git: a document can name clients. */
const FOLDER = 'economics/papers';

export function withPaper({ paper, ...report }, { root, args, on }) {
  if (!args[PAPER_FLAG]) return report;
  if (report.findings.length || report.unmeasured.length) return { ...report, notes: [...(report.notes ?? []), 'No workpaper was written: the check has to answer 0 first.'] };
  if (kernelProblem) return { ...report, unmeasured: [kernelProblem] };
  const spec = paper();
  const made = kernel.makeWorkpaper(root, {
    ...spec, department: DEPARTMENT, folder: FOLDER, producedBy: args.by ?? spec.producedBy, engagement: args.engagement ?? null,
    ...(args.users ? { intendedUsers: args.users.split(',').map((s) => s.trim()) } : {}),
  }, { on });
  return {
    ...report, findings: made.findings.map((message) => ({ at: 'workpaper', rule: 'not-kept', message })), unmeasured: made.unmeasured,
    notes: [...(report.notes ?? []), ...(made.code === 0 ? [`workpaper: ${made.paper}`, `document: ${made.body}`] : [])], ...(made.code === 0 ? { workpaper: made.paper } : {}),
  };
}

/** A cell of a table: a bar or a line break in a name would move the figures to another column. */
export const cell = (s) => String(s ?? '').replace(/[\\|]/g, '\\$&').replace(/\s+/g, ' ');
