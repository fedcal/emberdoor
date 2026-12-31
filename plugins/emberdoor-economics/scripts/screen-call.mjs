#!/usr/bin/env node
/**
 * screen-call: does each condition of a funding call have an answer that rests on a fact of the project?
 *
 *   node screen-call.mjs [--call <name>] [--root <dir>] [--on YYYY-MM-DD] [--json]
 *     --workpaper [--by <agent or person>] [--engagement <id>] [--users self,professional-adviser]
 *
 * Reads the conditions in grant-call-rules and the answers in grant-screening. A condition may stay
 * undetermined: it is then printed with what to ask, and it is no mistake. How many conditions are met is
 * not a result, and it is never printed as one.
 *
 * EXIT CODES: 0 every condition has an answer, or a question · 1 findings (a condition passed over, a ruling
 * in the place of a fact, a source past its day) · 2 could not measure (no rules, no answers). 2 wins over 1.
 * It writes only with --workpaper, and sends nothing. Node >= 22, standard library and the kernel.
 */
import { ruleFindings } from '../lib/grants.mjs';
import { compare, run } from '../lib/ledger-command.mjs';
import { openRegisters } from '../lib/ledger.mjs';
import { screen, screeningPaper } from '../lib/screening.mjs';

run({
  usage: 'screen-call.mjs [--call <name>] [--root <dir>] [--on YYYY-MM-DD] [--json] [--workpaper]',
  names: ['call'],
  papers: true,
  boundary: 'This does not say that the project is eligible, or that every condition of the call was copied. Only the funder answers that.',
  work: ({ root, args, on }) => {
    const got = openRegisters(root, ['grant-call-rules', 'grant-screening'], on);
    return compare(got, () => {
      const rules = got.rows['grant-call-rules'];
      const { rows, ...found } = screen(rules, got.rows['grant-screening'], args.call);
      return { ...found, findings: [...ruleFindings(rules), ...found.findings], paper: () => screeningPaper(root, rows, args.call) };
    });
  },
});
