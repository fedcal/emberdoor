#!/usr/bin/env node
/**
 * check-nexus-facts: for each US state we sell into, are the facts there that a professional needs?
 *
 *   node check-nexus-facts.mjs [--jurisdiction <us>] [--root <dir>] [--on YYYY-MM-DD] [--json]
 *
 * Reads the register sales-tax-nexus. A state without the statute it was read from and the day somebody read
 * it is a finding. NO STATE IS COVERED: the plugin ships no threshold and no rate, and this check compares
 * no sales with any rule. It says what is missing, never where a tax is due.
 *
 * EXIT CODES: 0 every fact is there · 1 findings · 2 could not measure (no register, a fact nobody knows, a
 * jurisdiction with no sales and use tax). 1 wins over 2. Node >= 22, standard library and the kernel.
 */
import { run } from '../lib/command.mjs';
import { checkNexusFacts } from '../lib/tax-checks.mjs';

run({
  usage: 'check-nexus-facts.mjs [--jurisdiction <us>] [--root <dir>] [--on YYYY-MM-DD] [--json]',
  names: ['on', 'jurisdiction'],
  work: ({ root, args }) => checkNexusFacts(root, { on: args.on, jurisdiction: args.jurisdiction }),
});
