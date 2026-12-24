#!/usr/bin/env node
/**
 * check-journal: does every entry balance, point to its document and lie in an open period, and is every
 * sealed entry still what was sealed?
 *
 *   node check-journal.mjs [--root <dir>] [--on YYYY-MM-DD] [--kept-seal <fingerprint>] [--json]
 *
 * Reads the registers chart-of-accounts, accounting-periods, journal and, when the project keeps it,
 * journal-seals. `--kept-seal` takes a seal somebody noted elsewhere and looks for it in the chain.
 *
 * EXIT CODES: 0 every rule holds · 1 findings · 2 could not measure (a register is missing or unreadable,
 * nobody chose the currency). 2 wins over 1. Writes nothing. Node >= 22, standard library and the kernel.
 */
import { checkJournal } from '../lib/checks.mjs';
import { run } from '../lib/command.mjs';

run({
  usage: 'check-journal.mjs [--root <dir>] [--on YYYY-MM-DD] [--kept-seal <fingerprint>] [--json]',
  names: ['on', 'kept-seal'],
  work: ({ root, args }) => checkJournal(root, { on: args.on, keptSeal: args['kept-seal'] }).report,
});
