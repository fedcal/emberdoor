/**
 * The checks as functions, so that a script, the sealing and a test ask the same question.
 * Node standard library only. Each returns { report, ... }; the report gives the exit code (books.mjs).
 */

import { formatAmount } from './amount.mjs';
import { codeOf, openBooks } from './books.mjs';
import { closeFindings } from './close.mjs';
import { invoiceFindings } from './invoices.mjs';
import { journalFindings } from './journal.mjs';
import { kernel } from './kernel.mjs';

const JOURNAL = ['chart-of-accounts', 'accounting-periods', 'journal'];
const SEALS = 'journal-seals';
const CLOSE = ['trial-balance', 'account-reconciliations'];
const LIMIT = {
  journal: 'This does not say that an entry is right, complete or allowed.',
  close: 'This does not say that the accounts are correct: that is for your accountant.',
  invoices: 'An intent is not an invoice: nothing here was issued. This does not say that the tax is right, or that the invoice holds what a country asks for.',
};
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function addTo(report, more) {
  return { ...report, findings: [...report.findings, ...more.findings], unmeasured: [...report.unmeasured, ...(more.unmeasured ?? [])] };
}

/** Documents that are a link: the engine accepts the address and opens nothing. */
function linkNote(values) {
  const links = new Set(values.filter((v) => typeof v === 'string' && /^https?:/i.test(v.trim())).map((v) => v.trim())).size;
  return links ? [`${plural(links, 'document is a link', 'documents are links')}, and nobody opened ${links === 1 ? 'it' : 'them'} here.`] : [];
}

/** What a clean answer means, said only of what was looked at. */
function journalSays(entries, seals, { sealed, closed }) {
  if (!entries.size) return ['The journal has no entries, so there was nothing to check.'];
  if (!seals.length) return ['This says the entries balance.'];
  return [`This says the entries balance, and that ${plural(sealed.size, 'sealed entry', 'sealed entries')} and ${plural(closed.size, 'closed period', 'closed periods')} are as they were sealed.`];
}

/** What nobody can see in these files alone. */
function sealNotes(seals, keptSeal) {
  if (!seals.length) return ['No seal was found, so nothing was checked for a later change.'];
  return [
    ...(keptSeal === undefined ? ['--kept-seal was not given, so this does not show whether the last seals were taken out, or all of them written again.'] : []),
    `Last seal: ${seals.at(-1).sha256}. Send it to your accountant, and give it back with --kept-seal.`,
  ];
}

export function checkJournal(root, { on, keptSeal } = {}) {
  const books = openBooks(root, { need: JOURNAL, may: [SEALS], on });
  const withLimit = { ...books.report, boundaries: [LIMIT.journal] };
  if (books.money === null) return { report: withLimit, books };
  const j = journalFindings(books, { keptSeal });
  const report = addTo(withLimit, j);
  const seals = books.rows[SEALS];
  // With something unread the numbers would be too low, and a broken chain has no last seal to send.
  const counted = report.unmeasured.length ? [] : [`${plural(j.entries.size, 'entry', 'entries')} in ${plural(books.rows.journal.length, 'line', 'lines')}, ${j.unsealed.length} not sealed yet, ${plural(j.closed.size, 'period', 'periods')} closed.`];
  const notes = [...counted, ...books.report.notes, ...linkNote(books.rows.journal.map((r) => r.document)), ...(codeOf(report) === 0 && j.entries.size ? sealNotes(seals, keptSeal) : [])];
  return { report: { ...report, notes, says: journalSays(j.entries, seals, j) }, books, journal: j };
}

export function checkClose(root, periodId, { on } = {}) {
  const first = checkJournal(root, { on });
  const withLimit = { ...first.report, notes: [], says: [], boundaries: [LIMIT.close] };
  if (codeOf(first.report) !== 0) return { ...first, report: { ...withLimit, notes: [...first.report.notes, 'The journal comes first: nothing else was compared.'] } };
  const { money, rows } = first.books;
  const period = rows['accounting-periods'].find((p) => kernel.normal(p.id) === kernel.normal(periodId));
  if (!period) return { ...first, report: { ...withLimit, unmeasured: [`${kernel.brief(periodId)} is not in the register accounting-periods`] } };
  const more = openBooks(root, { need: CLOSE, on });
  if (!more.whole) return { ...first, report: { ...withLimit, unmeasured: more.report.unmeasured } };
  const books = { ...first.books, rows: { ...rows, ...more.rows }, unread: more.unread };
  const c = closeFindings(books, period, first.journal, root);
  const accepted = c.tolerance === null ? '' : `${kernel.brief(formatAmount(c.tolerance, money.decimals))} ${money.currency}`;
  const day = `Compared as of ${books.on}, ${on === undefined ? 'today' : 'the day given with --on'}.`;
  const notes = [
    `${kernel.brief(period.id)}, ${period.first} to ${period.last}: ${plural(c.balances.size, 'account', 'accounts')} with entries, in ${money.currency}.`, day,
    ...c.notes, ...more.report.notes, ...linkNote([...rows.journal.map((r) => r.document), ...more.rows['account-reconciliations'].flatMap((r) => [r.statement, r.openItemsList])]),
  ];
  const says = [`This says the journal and the trial balance agree with each other${c.compared ? `, and that ${plural(c.compared, 'account agrees', 'accounts agree')} with the statement you recorded, within the difference you accept (${accepted})` : '. No account was compared with a statement'}.`];
  const notices = [...new Set([...first.report.notices, ...more.report.notices])];
  return { report: { ...addTo(more.report, c), notes, says, boundaries: [LIMIT.close], notices }, books, journal: first.journal, period };
}

export function checkInvoiceIntents(root, { on } = {}) {
  const { report, rows } = openBooks(root, { need: ['invoice-intents'], on, money: false });
  const { findings, added } = invoiceFindings(rows['invoice-intents']);
  const notes = [`${plural(added, 'row', 'rows')} added up.`, ...report.notes, ...linkNote(rows['invoice-intents'].map((r) => r.basis))];
  return { rows: rows['invoice-intents'], report: { ...addTo(report, { findings }), says: added ? ['This says that net and tax make each total, and that no two rows have the same issuer, series, number and rate.'] : [], boundaries: [LIMIT.invoices], notes } };
}
