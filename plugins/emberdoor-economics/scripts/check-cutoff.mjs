#!/usr/bin/env node
/**
 * check-cutoff: is each invoice booked in the months it belongs to, and is an accrual missing?
 *
 *   node check-cutoff.mjs [--root <dir>] [--on YYYY-MM-DD] [--json]
 *
 * Reads the register period-costs (invoice, months of the work, journal entries), and the journal and the
 * chart of accounts of emberdoor-accounting. A cost or an income in a month the work was not done in is a
 * finding; so is a month that has ended with nothing booked in it.
 *
 * EXIT CODES: 0 every invoice is in its months · 1 findings · 2 could not measure (a register is missing or
 * empty, or nobody chose the currency). 1 wins over 2. It writes no entry: your accountant decides how to
 * correct one. Node >= 22, standard library and the kernel.
 */
import { cutoff } from '../lib/cutoff.mjs';
import { compare, run } from '../lib/ledger-command.mjs';
import { openLedger } from '../lib/ledger.mjs';

run({
  usage: 'check-cutoff.mjs [--root <dir>] [--on YYYY-MM-DD] [--json]',
  boundary: 'This compares the invoices in your list. It does not say that the list is complete, or how an amount should be split over the months.',
  work: ({ root, on }) => {
    const books = openLedger(root, ['period-costs'], on);
    return compare(books, () => cutoff(books, on));
  },
});
