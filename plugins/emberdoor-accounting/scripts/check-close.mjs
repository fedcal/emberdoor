#!/usr/bin/env node
/**
 * check-close: is a period ready to be closed?
 *
 *   node check-close.mjs <period> [--root <dir>] [--on YYYY-MM-DD] [--json]
 *     --workpaper [--by <agent or person>] [--engagement <id>] [--users self,professional-adviser]
 *
 * Runs check-journal first and stops there if it does not answer 0. Then: the period is over, the earlier
 * ones are closed, its entries are sealed, the trial balance ties out with the journal account by account,
 * and every account that stays open and has entries is reconciled with a statement of the last day.
 *
 * EXIT CODES: 0 ready · 1 findings · 2 could not measure (no trial balance, no reconciliations, or nobody
 * chose the accepted difference). 2 wins over 1. Only with --workpaper, and
 * only after a 0, it writes the close file: what later work rests on. Node >= 22, standard library and the kernel.
 */
import { checkClose } from '../lib/checks.mjs';
import { run } from '../lib/command.mjs';
import { closePaper } from '../lib/papers.mjs';

run({
  usage: 'check-close.mjs <period> [--root <dir>] [--on YYYY-MM-DD] [--json] [--workpaper]',
  names: ['on'],
  words: [1, 1],
  papers: true,
  work: ({ root, args }) => { const close = checkClose(root, args.rest[0], { on: args.on }); return { ...close.report, paper: () => closePaper(root, close) }; },
});
