// The answer of every check of this plugin. Node standard library only.
// 0: what was checked holds. 1: defects. 2: something could not be measured and nothing was found; with both, 1 and both lists.
// A review line is not a defect and is never a pass: it sets `heuristic`, which the kernel check
// runner turns into `review` on exit 0.

import { flat, printJson } from './printable.mjs';

/** Names and values come from the project: `flat` lets none add a line, or redraw one, in what a person reads. */
export const createReport = () => ({ findings: [], reviews: [], unmeasured: [], notes: [], heuristic: false });

const add = (list) => (report, row, where, message) => { report[list].push({ row, where, message }); };
export const defect = add('findings');
export const unmeasured = add('unmeasured');
export const review = (report, row, where, message) => {
  report.reviews.push({ row, where, message });
  report.heuristic = true;
};
export const note = (report, message) => { if (!report.notes.includes(message)) report.notes.push(message); };
export const exitCode = (report) => (report.findings.length ? 1 : report.unmeasured.length ? 2 : 0);

function lastLine(report, code) {
  if (code !== 0) return `result ${code}: ${report.findings.length} defect(s), ${report.unmeasured.length} item(s) not measured.`;
  return report.heuristic ? 'result 0: no defect found. This is for review, not a pass.' : 'result 0: what was checked is clean.';
}

export function print(report, { title, notLookedAt, json = false }) {
  const code = exitCode(report);
  if (json) {
    process.stdout.write(`${printJson({ code, ...report, notLookedAt })}\n`);
    return code;
  }
  const line = (label, e) => `  ${label.padEnd(11)} ${e.row} ${e.where}: ${e.message}`;
  const lines = [title,
    ...report.findings.map((e) => line('DEFECT', e)),
    ...report.unmeasured.map((e) => line('UNMEASURED', e)),
    ...report.reviews.map((e) => line('REVIEW', e)),
    ...report.notes.map((n) => `  note        ${n}`),
    lastLine(report, code),
    `Not looked at: ${notLookedAt}`];
  process.stdout.write(`${lines.map(flat).join('\n')}\n`);
  return code;
}
