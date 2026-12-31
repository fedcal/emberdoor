#!/usr/bin/env node
/**
 * close-checklist-check: were the steps of a close done in their order, each with something to show?
 *
 *   node close-checklist-check.mjs <period> [--root <dir>] [--on YYYY-MM-DD] [--json]
 *
 * Reads the register close-checklist. An open step before a done one is a finding, and it is named.
 *
 * EXIT CODES: 0 the order holds (steps may still be open: they are counted) · 1 findings · 2 could not
 * measure (no checklist, or no step for the period). 1 wins over 2. Node >= 22, standard library and the kernel.
 */
import { run } from '../lib/command.mjs';
import { checkChecklist } from '../lib/draft-checks.mjs';

run({
  usage: 'close-checklist-check.mjs <period> [--root <dir>] [--on YYYY-MM-DD] [--json]',
  names: ['on'],
  words: [1, 1],
  work: ({ root, args }) => checkChecklist(root, args.rest[0], { on: args.on }),
});
