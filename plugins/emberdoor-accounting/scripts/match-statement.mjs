#!/usr/bin/env node
/**
 * match-statement: which lines of a bank statement have an entry in the journal, and which are left on each side?
 *
 *   node match-statement.mjs <period> --account <code> --file <export.csv> [--root <dir>] [--on YYYY-MM-DD] [--json]
 *     --workpaper [--by <agent or person>] [--engagement <id>] [--users self,professional-adviser]
 *
 * Two lines find each other when the amount is the same, the days are close enough and no other line could
 * take the place. How the bank writes its export, and how many days may pass, is in
 * accounting.statements.<code> of the configuration. Two payments that could be either are listed, not chosen.
 *
 * EXIT CODES: 0 every line was compared, and what is left is listed · 1 the journal has findings · 2 could not
 * measure (an export that cannot be read with certainty, no entry, nobody said how it is written). 2 wins over
 * 1. A line that is left is not a finding: a payment can be on its way. It writes only with --workpaper.
 * Node >= 22, standard library and the kernel.
 */
import { run } from '../lib/command.mjs';
import { matchStatement } from '../lib/match-statement.mjs';

run({
  usage: 'match-statement.mjs <period> --account <code> --file <export.csv> [--root <dir>] [--on YYYY-MM-DD] [--json] [--workpaper]',
  names: ['on', 'account', 'file'],
  words: [1, 1],
  papers: true,
  work: ({ root, args }) => matchStatement(root, args.rest[0], args),
});
