#!/usr/bin/env node
/**
 * check-records-chain: does a figure reach the tax return without anybody typing or pasting it?
 *
 *   node check-records-chain.mjs [--jurisdiction <uk>] [--root <dir>] [--on YYYY-MM-DD] [--json]
 *
 * Reads the register records-chain: each step from the first record to the return, and how the figure gets
 * there. The tax pack says which ways are digital links and which steps may be done by hand. It also prints
 * what the authority has announced and is not law yet.
 *
 * EXIT CODES: 0 every link is digital · 1 findings · 2 could not measure (no register, no step that sends
 * the return, a method nobody described, a jurisdiction with no such rule). 2 wins over 1. Opens no program
 * and sends nothing. Node >= 22, standard library and the kernel.
 */
import { run } from '../lib/command.mjs';
import { checkRecordsChain } from '../lib/tax-checks.mjs';

run({
  usage: 'check-records-chain.mjs [--jurisdiction <uk>] [--root <dir>] [--on YYYY-MM-DD] [--json]',
  names: ['on', 'jurisdiction'],
  work: ({ root, args }) => checkRecordsChain(root, { on: args.on, jurisdiction: args.jurisdiction }),
});
