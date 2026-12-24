/**
 * The journal: entries that balance, days inside open periods, corrections that name what they correct,
 * and seals that show a later change. Node standard library only; every sum is exact (see amount.mjs).
 *
 *   entriesOf(rows, money)               { entries: Map number -> entry, findings }
 *   fingerprint(previous, what, value)   the seal of one thing, chained to the seal before it
 *   entryValue(entry, money)             what a seal of an entry covers
 *   journalFindings(books, options)      { findings, entries, closed: Map period -> place in the chain, open: [] }
 *
 * WHAT A SEAL COVERS: number, day, kind, document, people, correction and, for each line, account, side,
 * amount and description, with the currency. Not the order of the lines, the ids of the rows or the notes.
 */

import crypto from 'node:crypto';

import { formatAmount, parseAmount, size, sum } from './amount.mjs';
import { kernel } from './kernel.mjs';

export const START = 'start';
const text = (v) => (kernel.isFilled(v) ? kernel.normal(String(v)) : null);
const plain = (v) => (kernel.isObject(v) ? Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)) : text(v));

function side(row, name, money, findings) {
  if (!kernel.isFilled(row[name])) return 0n;
  const units = parseAmount(row[name], money.decimals);
  if (units !== null && units >= 0n) return units;
  findings.push({ at: `entry ${text(row.entry)}  ${text(row.id) ?? ''}  ${name}`, rule: 'unreadable-amount', message: `${JSON.stringify(row[name])} is not an amount in ${money.currency} with at most ${money.decimals} decimals`, why: 'Nothing is rounded or guessed, so this entry was not added up.' });
  return null;
}

export function entriesOf(rows, money) {
  const entries = new Map();
  const findings = [];
  for (const row of rows) {
    const number = text(row.entry);
    if (number === null) continue; // the engine reports it
    const line = { account: text(row.account), debit: side(row, 'debit', money, findings), credit: side(row, 'credit', money, findings), description: text(row.description) };
    const entry = entries.get(number) ?? {
      number, date: text(row.date), kind: text(row.kind), document: plain(row.document),
      preparedBy: text(row.preparedBy), approvedBy: text(row.approvedBy), corrects: text(row.corrects), lines: [],
    };
    entries.set(number, { ...entry, lines: [...entry.lines, line] });
  }
  return { entries, findings };
}

export const readable = (entry) => entry.lines.every((l) => l.debit !== null && l.credit !== null);

export const fingerprint = (previous, what, value) => crypto.createHash('sha256').update(JSON.stringify([previous, what, value])).digest('hex');

export function entryValue(e, money) {
  const amount = (units) => (units === null ? null : formatAmount(units, money.decimals));
  const lines = e.lines.map((l) => JSON.stringify([l.account, amount(l.debit), amount(l.credit), l.description])).sort();
  return [money.currency, e.number, e.date, e.kind, e.document, e.preparedBy, e.approvedBy, e.corrects, lines];
}
export const periodValue = (p) => [text(p.id), p.first, p.last];

function balanceFindings(entries, money) {
  return [...entries.values()].filter(readable).flatMap((e) => {
    const [debit, credit] = [sum(e.lines.map((l) => l.debit)), sum(e.lines.map((l) => l.credit))];
    if (debit === credit) return [];
    const show = (u) => formatAmount(u, money.decimals);
    return [{ at: `entry ${e.number}`, rule: 'does-not-balance', message: `debit ${show(debit)}, credit ${show(credit)}, difference ${show(size(debit - credit))} ${money.currency}`, why: 'What leaves one account arrives in another, to the last cent.' }];
  });
}

const holds = (p, date) => date >= p.first && date <= p.last;

function periodFindings(entries, periods) {
  const usable = periods.filter((p) => kernel.isDate(p.first) && kernel.isDate(p.last));
  const out = usable.flatMap((p, i) => usable.slice(i + 1).filter((q) => p.first <= q.last && q.first <= p.last)
    .map((q) => ({ at: `period ${q.id}`, rule: 'periods-overlap', message: `it shares days with ${p.id}`, why: 'A day belongs to one period, or nobody can close it.' })));
  for (const e of entries.values()) {
    if (kernel.isDate(e.date) && !usable.some((p) => holds(p, e.date))) out.push({ at: `entry ${e.number}`, rule: 'day-in-no-period', message: `${e.date} is in no period of the register accounting-periods`, why: 'An entry outside every period is never closed.' });
  }
  return out;
}

function correctionFindings(entries) {
  return [...entries.values()].filter((e) => e.corrects !== null).flatMap((e) => {
    const at = `entry ${e.number}`;
    const original = entries.get(e.corrects);
    const why = 'A correction is read next to the entry it corrects.';
    if (e.corrects === e.number) return [{ at, rule: 'corrects-itself', message: 'it names its own number', why }];
    if (!original) return [{ at, rule: 'corrects-unknown', message: `there is no entry ${e.corrects}`, why }];
    return original.date > e.date ? [{ at, rule: 'corrects-the-future', message: `it is dated ${e.date}, and entry ${e.corrects} is dated ${original.date}`, why }] : [];
  });
}

/** Walk the chain once: is it whole, and does each sealed thing still have its fingerprint? */
function sealFindings(seals, entries, periods, money, keptSeal) {
  const findings = [];
  const sealed = new Map();
  const closed = new Map();
  let previous = START;
  const again = 'A sealed entry is final: put it back as it was, and write the change as a new entry of kind correction.';
  seals.forEach((s, i) => {
    const of = text(s.of);
    const at = `${s.covers} ${of}`;
    if (s.previous !== previous) findings.push({ at: `seal ${s.id}`, rule: 'broken-chain', message: 'it does not follow the seal before it', why: 'A seal was removed, added, moved or written by hand.' });
    previous = s.sha256;
    if (s.covers === 'period') {
      closed.set(of, i);
      const p = periods.find((x) => text(x.id) === of);
      if (!p) findings.push({ at, rule: 'closed-period-gone', message: `it was closed on ${s.sealedOn} and is no longer in the register`, why: 'A closed period stays closed.' });
      else if (fingerprint(s.previous, 'period', periodValue(p)) !== s.sha256) findings.push({ at, rule: 'closed-period-changed', message: `its days changed after it was closed on ${s.sealedOn}`, why: 'A closed period stays closed.' });
      return;
    }
    sealed.set(of, i);
    const e = entries.get(of);
    if (!e) findings.push({ at, rule: 'sealed-entry-gone', message: `it was sealed on ${s.sealedOn} and is no longer in the journal`, why: again });
    else if (fingerprint(s.previous, 'entry', entryValue(e, money)) !== s.sha256) findings.push({ at, rule: 'sealed-entry-changed', message: `it is not what was sealed on ${s.sealedOn}`, why: again });
  });
  if (keptSeal !== undefined && !seals.some((s) => s.sha256 === keptSeal)) findings.push({ at: 'the chain', rule: 'kept-seal-missing', message: 'the seal you kept is not in it', why: 'The seals were written again after the day you noted that one.' });
  for (const [id, place] of closed) {
    const p = periods.find((x) => text(x.id) === id);
    if (!p) continue;
    for (const e of entries.values()) {
      if (holds(p, e.date) && !(sealed.get(e.number) < place)) findings.push({ at: `entry ${e.number}`, rule: 'inside-a-closed-period', message: `it is dated ${e.date}, and ${id} was closed on ${seals[place].sealedOn}`, why: 'Write it in an open period, with its document.' });
    }
  }
  return { findings, sealed, closed };
}

/** `books` is what openBooks() returned; `keptSeal` is a fingerprint somebody noted elsewhere. */
export function journalFindings({ rows, money }, { keptSeal } = {}) {
  const periods = rows['accounting-periods'];
  const { entries, findings } = entriesOf(rows.journal, money);
  const seals = sealFindings(rows['journal-seals'], entries, periods, money, keptSeal);
  return {
    findings: [...findings, ...balanceFindings(entries, money), ...periodFindings(entries, periods), ...correctionFindings(entries), ...seals.findings],
    entries,
    closed: seals.closed,
    unsealed: [...entries.values()].filter((e) => !seals.sealed.has(e.number)),
  };
}
