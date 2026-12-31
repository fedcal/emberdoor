#!/usr/bin/env node
/**
 * cost-statement-check: does each cost we claim fit a rule of the call and an entry of the journal?
 *
 *   node cost-statement-check.mjs [--root <dir>] [--on YYYY-MM-DD] [--json]
 *
 * Reads the registers grant-costs and grant-call-rules, and the journal and the chart of accounts of
 * emberdoor-accounting. It names a cost in a category the call does not pay for or does not name, a cost the
 * ledger does not hold, an entry claimed for more than it holds, and a category over its budget.
 *
 * EXIT CODES: 0 nothing to correct · 1 findings (also when the rules are past their day) · 2 could not
 * measure (no rules, no ledger, or a rule that is unclear). 2 wins over 1. It sends nothing to a funder.
 * Node >= 22, standard library and the kernel.
 */
import { costFindings, ruleFindings } from '../lib/grants.mjs';
import { compare, run } from '../lib/ledger-command.mjs';
import { openLedger } from '../lib/ledger.mjs';

run({
  usage: 'cost-statement-check.mjs [--root <dir>] [--on YYYY-MM-DD] [--json]',
  boundary: 'This compares your list with rules you copied. Whether a cost is accepted is for the funder, and only for the funder.',
  work: ({ root, on }) => {
    const books = openLedger(root, ['grant-call-rules', 'grant-costs'], on);
    return compare(books, () => {
      const rules = books.rows['grant-call-rules'];
      const found = costFindings(books.rows['grant-costs'], rules, books);
      return { ...found, findings: [...ruleFindings(rules), ...found.findings] };
    });
  },
});
