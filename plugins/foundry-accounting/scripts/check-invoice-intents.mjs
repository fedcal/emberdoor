#!/usr/bin/env node
/**
 * check-invoice-intents: is each planned invoice complete, and do its net amount and tax make its total?
 *
 *   node check-invoice-intents.mjs [--root <dir>] [--on YYYY-MM-DD] [--json]
 *
 * Reads the register invoice-intents. It knows no country: which tax applies, and what an invoice must
 * hold by law, are not checked here.
 *
 * EXIT CODES: 0 every rule holds · 1 findings · 2 could not measure (no register, or it cannot be read).
 * 2 wins over 1. Writes nothing and issues nothing. Node >= 22, standard library and the kernel.
 */
import { checkInvoiceIntents } from '../lib/checks.mjs';
import { run } from '../lib/command.mjs';

run({
  usage: 'check-invoice-intents.mjs [--root <dir>] [--on YYYY-MM-DD] [--json]',
  names: ['on'],
  work: ({ root, args }) => checkInvoiceIntents(root, { on: args.on }).report,
});
