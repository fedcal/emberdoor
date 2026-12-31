#!/usr/bin/env node
/**
 * check-invoice-rules: does each planned invoice carry what the tax pack of a country lists?
 *
 *   node check-invoice-rules.mjs [--jurisdiction <eu|it>] [--root <dir>] [--on YYYY-MM-DD] [--json]
 *
 * Reads the register invoice-intents and, when the project keeps it, tax-rates. The first questions are the
 * ones of check-invoice-intents. Then: the details the law lists, the mentions it asks for in some cases, a
 * hole in the numbers, and the rate. No rate ships here: a row without one, and no table, is not measured.
 * Without --jurisdiction the setting accounting.jurisdiction is used.
 *
 * EXIT CODES: 0 every rule holds · 1 findings · 2 could not measure (no register, no rate, a jurisdiction
 * with no pack, a pack that must be read again). 2 wins over 1. Writes nothing, issues nothing and says of
 * no invoice that it is valid. Node >= 22, standard library and the kernel.
 */
import { run } from '../lib/command.mjs';
import { checkInvoiceRules } from '../lib/tax-checks.mjs';

run({
  usage: 'check-invoice-rules.mjs [--jurisdiction <eu|it>] [--root <dir>] [--on YYYY-MM-DD] [--json]',
  names: ['on', 'jurisdiction'],
  work: ({ root, args }) => checkInvoiceRules(root, { on: args.on, jurisdiction: args.jurisdiction }),
});
