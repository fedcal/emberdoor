/**
 * The checks as functions, so that a script, the sealing and a test ask the same question.
 * Node standard library only. Each returns { report, ... }; the report gives the exit code (books.mjs).
 */

import { formatAmount, parseAmount } from './amount.mjs';
import { codeOf, openBooks } from './books.mjs';
import { closeFindings } from './close.mjs';
import { journalFindings } from './journal.mjs';
import { kernel } from './kernel.mjs';

const JOURNAL = ['chart-of-accounts', 'accounting-periods', 'journal'];
const SEALS = 'journal-seals';
const CLOSE = ['trial-balance', 'account-reconciliations'];
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function addTo(report, more) {
  return { ...report, findings: [...report.findings, ...more.findings], unmeasured: [...report.unmeasured, ...(more.unmeasured ?? [])] };
}

export function checkJournal(root, { on, keptSeal } = {}) {
  const books = openBooks(root, { need: JOURNAL, may: [SEALS], on });
  if (books.money === null) return { report: books.report, books };
  const j = journalFindings(books, { keptSeal });
  const last = books.rows[SEALS].at(-1);
  const notes = [
    `${plural(j.entries.size, 'entry', 'entries')} in ${plural(books.rows.journal.length, 'line', 'lines')}, ${j.unsealed.length} not sealed yet, ${plural(j.closed.size, 'period', 'periods')} closed.`,
    ...(last ? [`Last seal: ${last.sha256}. Send it to your accountant: with it, --kept-seal shows whether the seals were written again.`] : []),
  ];
  const boundaries = ['This says the entries balance and the final ones did not change. It does not say an entry is right, complete or allowed.'];
  return { report: { ...addTo(books.report, j), notes, boundaries }, books, journal: j };
}

export function checkClose(root, periodId, { on } = {}) {
  const first = checkJournal(root, { on });
  if (codeOf(first.report) !== 0) return { ...first, report: { ...first.report, notes: [...first.report.notes, 'The journal comes first: nothing else was compared.'] } };
  const { money, rows } = first.books;
  const period = rows['accounting-periods'].find((p) => kernel.normal(p.id) === kernel.normal(periodId));
  if (!period) return { ...first, report: { ...first.report, unmeasured: [`${periodId} is not in the register accounting-periods`] } };
  const more = openBooks(root, { need: CLOSE, on });
  const books = { ...first.books, rows: { ...rows, ...more.rows } };
  const c = closeFindings(books, period, first.journal, root);
  const report = addTo({ ...more.report, notes: [`${period.id}, ${period.first} to ${period.last}: ${plural(c.balances.size, 'account', 'accounts')} with entries, in ${money.currency}.`] }, c);
  const boundaries = ['This says the figures agree with each other and with the statements you recorded. It does not say the accounts are correct: that is for your accountant.'];
  return { report: { ...report, boundaries, notices: [...new Set([...first.report.notices, ...report.notices])] }, books, journal: first.journal, period };
}

export function checkInvoiceIntents(root, { on } = {}) {
  const { report, rows } = openBooks(root, { need: ['invoice-intents'], on, money: false });
  const findings = rows['invoice-intents'].flatMap((r) => {
    const at = `invoice ${r.number}  ${r.id}`;
    const [net, tax, total] = ['net', 'tax', 'total'].map((k) => parseAmount(r[k], r.decimals));
    if ([net, tax, total].includes(null)) return [{ at, rule: 'unreadable-amount', message: `net, tax or total is not an amount in ${r.currency} with at most ${r.decimals} decimals`, why: 'Nothing is rounded or guessed.' }];
    if (net + tax === total) return [];
    return [{ at, rule: 'total-does-not-add-up', message: `net and tax make ${formatAmount(net + tax, r.decimals)}, the total says ${formatAmount(total, r.decimals)} ${r.currency}`, why: 'The customer pays the total.' }];
  });
  const boundaries = ['An intent is not an invoice: nothing here was issued. This does not say that the tax is right, or that the invoice holds what a country asks for.'];
  return { report: { ...addTo(report, { findings }), boundaries, notes: [`${plural(rows['invoice-intents'].length, 'row', 'rows')} added up.`] } };
}
