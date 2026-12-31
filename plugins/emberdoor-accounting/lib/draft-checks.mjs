/** The three checks before the accountant sees a draft: steps, statements, choices. Node standard library only. */

import { parseAmount } from './amount.mjs';
import { configName, openBooks } from './books.mjs';
import { checklistFindings, policyFindings, tieFindings } from './draft.mjs';
import { kernel } from './kernel.mjs';
import { closeFile, statementsPaper } from './papers.mjs';

const forPeriod = (rows, id) => rows.filter((r) => kernel.normal(String(r.period)) === kernel.normal(String(id)));
const done = (report, more, { says, boundary }) => ({
  ...report, findings: [...report.findings, ...(more.findings ?? [])], unmeasured: [...report.unmeasured, ...(more.unmeasured ?? [])],
  notes: [...(more.notes ?? []), ...report.notes], says: [says], boundaries: [boundary],
});

export function checkChecklist(root, period, { on } = {}) {
  const { report, rows } = openBooks(root, { need: ['close-checklist', 'accounting-periods'], on, money: false });
  const steps = forPeriod(rows['close-checklist'], period);
  const open = steps.filter((s) => s.state === 'open').length;
  const more = steps.length ? { findings: checklistFindings(steps), notes: [`${steps.length} steps, ${open} still open.`] } : { unmeasured: [`no step is listed for ${kernel.brief(period)}`] };
  return done(report, more, { says: 'This says that no step was done before an earlier one, and that each step done has something to show.', boundary: 'It does not say that the period is ready: open steps are counted, not judged.' });
}

function acceptedDifference(root, money) {
  const chosen = kernel.config(root).accounting?.tolerances?.statements;
  const units = chosen === undefined || money === null ? null : parseAmount(String(chosen), money.decimals);
  return units === null || units < 0n ? null : units;
}

export function checkStatements(root, period, { on, keep = false } = {}) {
  const { report, rows, money } = openBooks(root, { need: ['statement-lines', 'trial-balance', 'accounting-periods', 'chart-of-accounts'], on });
  const words = { says: 'This says that every account of the trial balance is on one line of the draft, and that each line is the sum of its accounts within the difference you accept.', boundary: 'This is a draft for an accountant, not financial statements. It does not say that the layout or a choice follows an accounting framework.' };
  if (money === null) return done(report, {}, words);
  const tolerance = acceptedDifference(root, money);
  const lines = forPeriod(rows['statement-lines'], period);
  const trial = forPeriod(rows['trial-balance'], period);
  const missing = [
    ...(tolerance === null ? [`How large a difference between a line and its accounts do you accept? (set accounting.tolerances.statements in ${configName(root)}, for example "0")`] : []),
    ...(lines.length ? [] : [`no line of a draft is listed for ${kernel.brief(period)}`]),
    ...(trial.length ? [] : [`the trial balance has no account for ${kernel.brief(period)}`]),
  ];
  if (missing.length) return done(report, { unmeasured: missing }, words);
  const close = keep ? closeFile(root, period, { on }) : null;
  const found = { findings: [...(close?.report.findings ?? []), ...tieFindings(lines, trial, { money, tolerance })], unmeasured: close?.report.unmeasured, notes: [`${trial.length} accounts on ${lines.length} lines.`] };
  return { ...done(report, found, words), paper: () => statementsPaper(root, { period, lines, money }, close.paper) };
}

export function checkPolicies(root, { on } = {}) {
  const { report, rows } = openBooks(root, { need: ['accounting-policies'], on, money: false });
  return done(report, { findings: policyFindings(rows['accounting-policies']) }, { says: 'This says that each choice names a paragraph, a page and a person, and quotes no more than it may.', boundary: 'Text copied without quotation marks outside the field quotation is not found. It does not say that a choice is allowed.' });
}
