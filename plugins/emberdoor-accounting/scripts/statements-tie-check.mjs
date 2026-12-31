#!/usr/bin/env node
/**
 * statements-tie-check: is every account of the trial balance on one line of the draft, with the right sum?
 *
 *   node statements-tie-check.mjs <period> [--root <dir>] [--on YYYY-MM-DD] [--json]
 *     --workpaper [--by <agent or person>] [--engagement <id>] [--users self,professional-adviser]
 *
 * Reads the registers statement-lines and trial-balance. It produces no statements and chooses no layout:
 * the draft is for an accountant.
 *
 * --workpaper keeps the draft, and asks first for the close file of the period (close-file-check.mjs).
 *
 * EXIT CODES: 0 the draft ties · 1 an account on no line or on two, or a line that differs by more than
 * accounting.tolerances.statements · 2 could not measure (a register is missing, or nobody chose that
 * difference). 2 wins over 1. Node >= 22, standard library and the kernel.
 */
import { run } from '../lib/command.mjs';
import { checkStatements } from '../lib/draft-checks.mjs';

run({
  usage: 'statements-tie-check.mjs <period> [--root <dir>] [--on YYYY-MM-DD] [--json] [--workpaper]',
  names: ['on'],
  words: [1, 1],
  papers: true,
  work: ({ root, args }) => checkStatements(root, args.rest[0], { on: args.on, keep: args.workpaper }),
});
