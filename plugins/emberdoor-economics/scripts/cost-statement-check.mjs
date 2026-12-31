#!/usr/bin/env node
/**
 * cost-statement-check: does each cost we claim fit a rule of the call and an entry of the journal?
 *
 *   node cost-statement-check.mjs [--root <dir>] [--on YYYY-MM-DD] [--json]
 *     --workpaper --from <first day> --to <last day> [--call <name>] [--by <agent or person>] [--engagement <id>]
 *
 * Reads the registers grant-costs and grant-call-rules, and the journal and the chart of accounts of
 * emberdoor-accounting. It names a cost in a category the call does not pay for or does not name, a cost the
 * ledger does not hold, an entry claimed for more than it holds, and a category over its budget.
 *
 * --workpaper keeps the statement of a period. It asks more: the timesheets of the period are checked with the costs,
 * because a funder reads the two together. It is for one call: with costs of several in the period, --call says which.
 *
 * EXIT CODES: 0 nothing to correct · 1 findings (also when the rules are past their day) · 2 could not
 * measure (no rules, no ledger, a rule that is unclear, or several calls and nobody said which). 2 wins over 1. It sends nothing to a funder.
 * Node >= 22, standard library and the kernel.
 */
import { hoursLimit, ofOneCall, periodOf, statementPaper } from '../lib/grant-paper.mjs';
import { costFindings, ruleFindings, timesheetFindings } from '../lib/grants.mjs';
import { compare, run } from '../lib/ledger-command.mjs';
import { openLedger } from '../lib/ledger.mjs';

/** The hours of the period, checked, and the specification of the workpaper. */
function statement(root, books, args) {
  const [period, limit] = [periodOf(args), hoursLimit(root)];
  if (period.unmeasured || limit.unmeasured) return { unmeasured: [...(period.unmeasured ?? []), ...(limit.unmeasured ?? [])] };
  const chosen = ofOneCall(books.rows['grant-costs'], books.moves, period, args.call);
  const hours = books.rows['grant-timesheets'].filter((h) => h.day >= period.from && h.day <= period.to);
  const missing = [...(chosen.unmeasured ?? []), ...(hours.length ? [] : ['no timesheet is dated in the period'])];
  return missing.length ? { unmeasured: missing } : { findings: timesheetFindings(hours, limit), paper: () => statementPaper(root, books, { ...chosen, hours }, period) };
}

run({
  usage: 'cost-statement-check.mjs [--root <dir>] [--on YYYY-MM-DD] [--json]',
  names: ['from', 'to', 'call'],
  papers: true,
  boundary: 'This compares your list with rules you copied. Whether a cost is accepted is for the funder, and only for the funder.',
  work: ({ root, args, on }) => {
    const books = openLedger(root, ['grant-call-rules', 'grant-costs', ...(args.workpaper ? ['grant-timesheets'] : [])], on);
    return compare(books, () => {
      const rules = books.rows['grant-call-rules'];
      const found = costFindings(books.rows['grant-costs'], rules, books);
      const more = args.workpaper ? statement(root, books, args) : {};
      return { ...found, ...more, findings: [...ruleFindings(rules), ...found.findings, ...(more.findings ?? [])], unmeasured: [...found.unmeasured, ...(more.unmeasured ?? [])] };
    });
  },
});
