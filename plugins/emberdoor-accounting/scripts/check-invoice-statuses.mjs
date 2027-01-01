#!/usr/bin/env node
/**
 * check-invoice-statuses: does our program count an invoice as issued before the official system said so?
 *
 *   node check-invoice-statuses.mjs [--jurisdiction <it>] [--root <dir>] [--on YYYY-MM-DD] [--json]
 *
 * Reads the register invoice-statuses: each status of the invoicing program, what has happened when an
 * invoice gets it, and whether it counts as issued. The tax pack names the receipts that attest it. A
 * generated invoice is not an issued one, and a rejected one never was.
 *
 * EXIT CODES: 0 no status is early · 1 findings · 2 could not measure (no register, or a jurisdiction whose
 * pack does not say when an invoice is issued). 1 wins over 2. Writes nothing and opens no program.
 * Node >= 22, standard library and the kernel.
 */
import { run } from '../lib/command.mjs';
import { checkInvoiceStatuses } from '../lib/tax-checks.mjs';

run({
  usage: 'check-invoice-statuses.mjs [--jurisdiction <it>] [--root <dir>] [--on YYYY-MM-DD] [--json]',
  names: ['on', 'jurisdiction'],
  work: ({ root, args }) => checkInvoiceStatuses(root, { on: args.on, jurisdiction: args.jurisdiction }),
});
