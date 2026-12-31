/**
 * The journal: entries that balance, days inside open periods, corrections that name what they correct,
 * and seals that show a later change. Node standard library only; every sum is exact (see amount.mjs).
 *
 *   entriesOf(rows, money)               { entries: Map number -> entry, findings }
 *   fingerprint(previous, what, value)   the seal of one thing, chained to the seal before it
 *   entryValue(entry, money)             what a seal of an entry covers
 *   firstRangeOf(days, ranges)           Map day -> the first of the ranges that holds it
 *   journalFindings(books, options)      { findings, entries, sealed, closed: Map period -> place in the chain, unsealed: [] }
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
  findings.push({ at: `entry ${text(row.entry)}  ${text(row.id) ?? ''}  ${name}`, rule: 'unreadable-amount', message: `${kernel.show(row[name])} is not an amount in ${money.currency} with at most ${money.decimals} decimals`, why: 'Nothing is rounded or guessed, so this entry was not added up.' });
  return null;
}

export function entriesOf(rows, money) {
  const entries = new Map();
  const findings = [];
  for (const row of rows) {
    const number = text(row.entry);
    if (number === null) continue; // the engine reports it
    const line = { account: text(row.account), debit: side(row, 'debit', money, findings), credit: side(row, 'credit', money, findings), description: text(row.description) };
    const entry = entries.get(number);
    if (entry) entry.lines.push(line); // a new list for every line would take a time that grows with the square
    else entries.set(number, {
      number, date: text(row.date), kind: text(row.kind), document: plain(row.document),
      preparedBy: text(row.preparedBy), approvedBy: text(row.approvedBy), corrects: text(row.corrects), lines: [line],
    });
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
    const show = (u) => kernel.brief(formatAmount(u, money.decimals));
    return [{ at: `entry ${e.number}`, rule: 'does-not-balance', message: `debit ${show(debit)}, credit ${show(credit)}, difference ${show(size(debit - credit))} ${money.currency}`, why: 'What leaves one account arrives in another, to the last cent.' }];
  });
}

const isRange = (p) => kernel.isDate(p.first) && kernel.isDate(p.last);

/**
 * Map day -> the first of `ranges` that holds it. A day that has its range is skipped from then on, so
 * the work grows with the days and the ranges, and not with one times the other.
 */
export function firstRangeOf(days, ranges) {
  const sorted = [...new Set(days)].sort();
  const next = Array.from({ length: sorted.length + 1 }, (_, i) => i); // the first day from i on without a range
  const free = (from) => {
    let end = from;
    while (next[end] !== end) end = next[end];
    for (let i = from; next[i] !== end;) { const after = next[i]; next[i] = end; i = after; }
    return end;
  };
  const firstFrom = (day) => {
    let [low, high] = [0, sorted.length];
    while (low < high) { const mid = (low + high) >> 1; if (sorted[mid] < day) low = mid + 1; else high = mid; }
    return low;
  };
  const out = new Map();
  for (const r of ranges) {
    for (let i = free(firstFrom(r.first)); i < sorted.length && sorted[i] <= r.last; i = free(i)) { out.set(sorted[i], r); next[i] = i + 1; }
  }
  return out;
}

/** Sorted by its first day, a period can only share days with the one before it that ends last. */
function overlaps(periods) {
  const out = [];
  let longest = null;
  for (const p of periods.filter((x) => x.first <= x.last).sort((a, b) => (a.first < b.first ? -1 : a.first > b.first ? 1 : 0))) {
    if (longest && p.first <= longest.last) out.push({ at: `period ${p.id}`, rule: 'periods-overlap', message: `it shares days with ${kernel.brief(longest.id)}`, why: 'A day belongs to one period, or nobody can close it.' });
    if (!longest || p.last > longest.last) longest = p;
  }
  return out;
}

function periodFindings(entries, periods) {
  const usable = periods.filter(isRange);
  const dated = [...entries.values()].filter((e) => kernel.isDate(e.date));
  const place = firstRangeOf(dated.map((e) => e.date), usable);
  return [...overlaps(usable), ...dated.filter((e) => !place.has(e.date))
    .map((e) => ({ at: `entry ${e.number}`, rule: 'day-in-no-period', message: `${e.date} is in no period of the register accounting-periods`, why: 'An entry outside every period is never closed.' }))];
}

function correctionFindings(entries) {
  return [...entries.values()].filter((e) => e.corrects !== null).flatMap((e) => {
    const at = `entry ${e.number}`;
    const original = entries.get(e.corrects);
    const why = 'A correction is read next to the entry it corrects.';
    if (e.corrects === e.number) return [{ at, rule: 'corrects-itself', message: 'it names its own number', why }];
    if (!original) return [{ at, rule: 'corrects-unknown', message: `there is no entry ${kernel.brief(e.corrects)}`, why }];
    return original.date > e.date ? [{ at, rule: 'corrects-the-future', message: `it is dated ${e.date}, and entry ${kernel.brief(e.corrects)} is dated ${original.date}`, why }] : [];
  });
}

/** Walk the chain once: is it whole, and does each sealed thing still have its fingerprint? */
function sealFindings(seals, entries, periods, money, keptSeal) {
  const findings = [];
  const sealed = new Map();
  const closed = new Map();
  const byId = new Map();
  for (const p of periods) if (!byId.has(text(p.id))) byId.set(text(p.id), p);
  let previous = START;
  const again = 'A sealed entry is final: put it back as it was, and write the change as a new entry of kind correction.';
  seals.forEach((s, i) => {
    const of = text(s.of);
    const at = `${s.covers} ${of}`;
    if (s.previous !== previous) findings.push({ at: `seal ${s.id}`, rule: 'broken-chain', message: 'it does not follow the seal before it', why: 'A seal was removed, added, moved or written by hand.' });
    previous = s.sha256;
    if (s.covers === 'period') {
      closed.set(of, i);
      const p = byId.get(of);
      if (!p) findings.push({ at, rule: 'closed-period-gone', message: `it was closed on ${s.sealedOn} and is no longer in the register`, why: 'A closed period stays closed.' });
      else if (fingerprint(s.previous, 'period', periodValue(p)) !== s.sha256) findings.push({ at, rule: 'closed-period-changed', message: `its days changed after it was closed on ${s.sealedOn}`, why: 'A closed period stays closed.' });
      return;
    }
    sealed.set(of, i);
    const e = entries.get(of);
    if (!e) findings.push({ at, rule: 'sealed-entry-gone', message: `it was sealed on ${s.sealedOn} and is no longer in the journal`, why: again });
    else if (fingerprint(s.previous, 'entry', entryValue(e, money)) !== s.sha256) findings.push({ at, rule: 'sealed-entry-changed', message: `it is not what was sealed on ${s.sealedOn}`, why: again });
  });
  if (keptSeal !== undefined && !seals.some((s) => s.sha256 === keptSeal.trim().toLowerCase())) findings.push({ at: 'the chain', rule: 'kept-seal-missing', message: 'the seal you kept is not in it', why: 'The seals were written again after the day you noted that one.' });
  // In the order in which they were closed: an entry sealed before the first of them was sealed before the others.
  const ranges = [...closed].filter(([id]) => byId.has(id) && isRange(byId.get(id))).sort(([, a], [, b]) => a - b)
    .map(([id, place]) => ({ id, place, first: byId.get(id).first, last: byId.get(id).last }));
  const dated = [...entries.values()].filter((e) => kernel.isDate(e.date));
  const range = firstRangeOf(dated.map((e) => e.date), ranges);
  for (const e of dated) {
    const { id, place } = range.get(e.date) ?? {};
    if (id !== undefined && !(sealed.get(e.number) < place)) findings.push({ at: `entry ${e.number}`, rule: 'inside-a-closed-period', message: `it is dated ${e.date}, and ${kernel.brief(id)} was closed on ${seals[place].sealedOn}`, why: 'Write it in an open period, with its document.' });
  }
  return { findings, sealed, closed };
}

/** `books` is what openBooks() returned; `keptSeal` is a fingerprint somebody noted elsewhere. */
export function journalFindings({ rows, money, unread = new Set(), notRead = new Set() }, { keptSeal } = {}) {
  const periods = rows['accounting-periods'];
  const { entries, findings } = entriesOf(rows.journal, money);
  const seals = sealFindings(rows['journal-seals'], entries, periods, money, keptSeal);
  // A register nobody could read says nothing of the others: nothing sealed is gone. Nor is a day outside periods nobody wrote.
  const hidden = new Set([
    ...(unread.has('accounting-periods') ? ['day-in-no-period'] : []), ...(notRead.has('accounting-periods') ? ['closed-period-gone'] : []),
    ...(notRead.has('journal') ? ['sealed-entry-gone'] : []),
  ]);
  const known = (f) => !hidden.has(f.rule);
  return {
    findings: [...findings, ...balanceFindings(entries, money), ...periodFindings(entries, periods), ...correctionFindings(entries), ...seals.findings].filter(known),
    entries,
    sealed: seals.sealed,
    closed: seals.closed,
    unsealed: [...entries.values()].filter((e) => !seals.sealed.has(e.number)),
  };
}
