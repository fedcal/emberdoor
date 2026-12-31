/**
 * Is a period ready to be closed? Node standard library only; every sum is exact (see amount.mjs).
 *
 *   balancesAt(entries, day)          Map account -> balance on the evening of that day; debit is positive
 *   closeFindings(books, period, j)   { findings, unmeasured, notes }. `j` is what journalFindings() returned
 *                                     also `compared`, the accounts held against a statement, and `tolerance`
 *
 * The balance of an account is the sum of all its lines up to the last day of the period, so the journal
 * must reach back to an opening entry.
 */

import { formatAmount, parseAmount, size, sum } from './amount.mjs';
import { configName } from './books.mjs';
import { readable } from './journal.mjs';
import { kernel } from './kernel.mjs';

/** Accounts that stay open from year to year. */
const BALANCE_SHEET = ['asset', 'liability', 'equity'];
const key = (v) => kernel.normal(String(v ?? ''));
const byCode = (a, b) => a.localeCompare(b, 'en', { numeric: true });

export function balancesAt(entries, day) {
  const out = new Map();
  for (const e of entries.values()) {
    if (e.date > day || !readable(e)) continue;
    for (const l of e.lines) out.set(l.account, (out.get(l.account) ?? 0n) + l.debit - l.credit);
  }
  return out;
}

function trialFindings(rows, balances, period, money) {
  const show = (u) => `${kernel.brief(formatAmount(size(u), money.decimals))} ${u < 0n ? 'credit' : 'debit'}`;
  const mine = rows['trial-balance'].filter((r) => key(r.period) === key(period.id));
  if (!mine.length) return { findings: [], unmeasured: [`the register trial-balance has no row for ${period.id}, so nothing was compared with the accounting program`] };
  const findings = [];
  const shown = new Map();
  for (const r of mine) {
    const [debit, credit] = ['debit', 'credit'].map((k) => (kernel.isFilled(r[k]) ? parseAmount(r[k], money.decimals) : 0n));
    if (debit === null || credit === null) findings.push({ at: `account ${r.account}`, rule: 'unreadable-amount', message: `its balance is not an amount in ${money.currency} with at most ${money.decimals} decimals`, why: 'Nothing is rounded or guessed.' });
    else shown.set(key(r.account), debit - credit);
  }
  if (findings.length) return { findings, unmeasured: [] };
  const total = sum([...shown.values()]);
  if (total !== 0n) findings.push({ at: `trial balance ${period.id}`, rule: 'trial-balance-does-not-balance', message: `debits and credits differ by ${kernel.brief(formatAmount(size(total), money.decimals))} ${money.currency}`, why: 'All debit balances together equal all credit balances.' });
  for (const account of [...new Set([...balances.keys(), ...shown.keys()])].sort(byCode)) {
    const [journal, program] = [balances.get(account) ?? 0n, shown.get(account)];
    if (program === undefined && journal !== 0n) findings.push({ at: `account ${account}`, rule: 'not-in-the-trial-balance', message: `the journal gives ${show(journal)}, and the trial balance has no row for it`, why: 'Both must show the same accounts.' });
    else if (program !== undefined && program !== journal) findings.push({ at: `account ${account}`, rule: 'does-not-tie', message: `the journal gives ${show(journal)}, the trial balance ${show(program)}`, why: 'An entry is missing on one side, or was changed there.' });
  }
  return { findings, unmeasured: [] };
}

/** The accepted difference, or null when nobody chose it. */
function chosenTolerance(root, money) {
  const raw = kernel.config(root).accounting?.tolerances?.reconciliation;
  const units = raw === undefined ? null : parseAmount(String(raw), money.decimals);
  return units !== null && units >= 0n ? units : null;
}

function reconciliationFindings({ rows, money, unread }, balances, period, root) {
  const tolerance = chosenTolerance(root, money);
  if (unread.has('account-reconciliations')) return { findings: [], unmeasured: [], notes: [], compared: 0, tolerance };
  const moved = rows['chart-of-accounts'].filter((a) => BALANCE_SHEET.includes(a.kind) && balances.has(key(a.id)));
  const mine = rows['account-reconciliations'].filter((r) => key(r.period) === key(period.id));
  const has = new Set(mine.map((r) => key(r.account)));
  const show = (u) => kernel.brief(formatAmount(u, money.decimals));
  const findings = moved.filter((a) => !has.has(key(a.id))).map((a) => ({ at: `account ${a.id}`, rule: 'not-reconciled', message: `${kernel.brief(a.name)} has no reconciliation for ${kernel.brief(period.id)}`, why: 'An account that stays open is compared with something outside the books before the period closes.' }));
  if (mine.length && tolerance === null) return { findings, unmeasured: [`Which unexplained difference do you accept between an account and its statement? (set accounting.tolerances.reconciliation in ${configName(root)}, for example "0")`], notes: [], compared: 0, tolerance };
  const notes = [];
  let compared = 0;
  for (const r of mine) {
    const at = `account ${r.account}`;
    if (r.balanceOn !== period.last) findings.push({ at, rule: 'balance-of-another-day', message: `the statement shows ${r.balanceOn}, the period ends on ${period.last}`, why: 'Two days cannot be compared.' });
    const [outside, open] = [parseAmount(r.statementBalance, money.decimals), kernel.isFilled(r.openItems) ? parseAmount(r.openItems, money.decimals) : 0n];
    if (outside === null || open === null) { findings.push({ at, rule: 'unreadable-amount', message: `its reconciliation holds an amount that is not in ${money.currency} with at most ${money.decimals} decimals`, why: 'Nothing is rounded or guessed.' }); continue; }
    const journal = balances.get(key(r.account)) ?? 0n;
    const left = journal - outside - open;
    compared += 1;
    if (left !== 0n && size(left) <= tolerance) notes.push(`${at}: ${show(left)} ${money.currency} is not explained, and you accept up to ${show(tolerance)}.`);
    if (size(left) > tolerance) findings.push({ at, rule: 'unexplained-difference', message: `journal ${show(journal)}, statement ${show(outside)}, explained ${show(open)}: ${show(left)} ${money.currency} is left, and you accept ${show(tolerance)}`, why: 'Find the entry or the item that explains it.' });
  }
  return { findings, unmeasured: [], notes, compared, tolerance };
}

export function closeFindings(books, period, { entries, closed, unsealed }, root) {
  const findings = [];
  const at = `period ${period.id}`;
  if (period.last >= books.on) findings.push({ at, rule: 'not-over-yet', message: `its last day is ${period.last}`, why: 'Entries can still arrive.' });
  for (const p of books.rows['accounting-periods']) {
    if (p.last < period.first && !closed.has(key(p.id))) findings.push({ at, rule: 'earlier-period-open', message: `${kernel.brief(p.id)} is not closed`, why: 'Periods are closed in order, or the balances they pass on can still move.' });
  }
  for (const e of unsealed) {
    if (e.date <= period.last) findings.push({ at: `entry ${e.number}`, rule: 'not-sealed', message: `it is dated ${e.date} and can still be changed`, why: 'Seal the entries, then close.' });
  }
  const balances = balancesAt(entries, period.last);
  const reconciled = reconciliationFindings(books, balances, period, root);
  const parts = [trialFindings(books.rows, balances, period, books.money), reconciled];
  return { findings: [...findings, ...parts.flatMap((p) => p.findings)], unmeasured: parts.flatMap((p) => p.unmeasured), balances, notes: reconciled.notes, compared: reconciled.compared, tolerance: reconciled.tolerance };
}
