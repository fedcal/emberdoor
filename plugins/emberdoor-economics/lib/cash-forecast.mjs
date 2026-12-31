/**
 * A weekly cash forecast: built from a plan and a bank balance, and checked line by line.
 * Node standard library only. All sums are in minor units (see money.mjs).
 *
 *   planProblems(plan)                         why a plan cannot be used, as sentences
 *   buildForecast(plan, opening, weeks)        { forecast, notes }
 *   checkForecast(forecast, opening, opts)     { findings, unmeasured, signals, figures }
 */

import { addDays, addMonths, daysBetween, fromMinor, isDay, toMinor } from './money.mjs';
import { specProblems } from './bank-export.mjs';

export const FORMAT = 'cash-forecast.1';
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const filled = (v) => typeof v === 'string' && v.trim() !== '';

/** How often a line comes back: the n-th day after its first. */
export const EVERY = Object.freeze({
  once: (first, n) => (n === 0 ? first : null),
  week: (first, n) => addDays(first, 7 * n),
  'two-weeks': (first, n) => addDays(first, 14 * n),
  month: (first, n) => addMonths(first, n),
  quarter: (first, n) => addMonths(first, 3 * n),
  year: (first, n) => addMonths(first, 12 * n),
});

const LINE_KEYS = ['id', 'name', 'direction', 'amount', 'first', 'every', 'until', 'driver'];
const PLAN_KEYS = ['currency', 'decimals', 'start', 'bank', 'lines'];
export const decimalsOf = (doc) => doc.decimals ?? 2;

function lineProblems(line, plan, seen) {
  if (!isObject(line)) return ['a line must be an object'];
  const at = `line ${JSON.stringify(line.id ?? line.name ?? '?')}`;
  const out = Object.keys(line).filter((k) => !LINE_KEYS.includes(k)).map((k) => `${at}: ${k} is not known`);
  if (!filled(line.id)) out.push(`${at}: id is missing`);
  else if (seen.has(line.id)) out.push(`${at}: the id is used twice`);
  seen.add(line.id);
  if (!filled(line.name)) out.push(`${at}: name is missing`);
  if (!['in', 'out'].includes(line.direction)) out.push(`${at}: direction must be "in" or "out"`);
  if (!filled(line.driver)) out.push(`${at}: driver is missing: say why this money moves, and where that is written`);
  const minor = toMinor(line.amount, decimalsOf(plan));
  if (minor === null || minor <= 0) out.push(`${at}: amount must be above zero, with at most ${decimalsOf(plan)} decimals`);
  const every = line.every ?? 'once';
  if (!Object.hasOwn(EVERY, every)) out.push(`${at}: every must be one of ${Object.keys(EVERY).join(', ')}`);
  if (!isDay(line.first)) out.push(`${at}: first must be a day as YYYY-MM-DD`);
  else if (every === 'once' && isDay(plan.start) && line.first < plan.start) out.push(`${at}: it is dated ${line.first}, before the forecast starts: write the day you now expect it, or remove it if it has happened`);
  if (line.until !== undefined && (!isDay(line.until) || line.until < line.first)) out.push(`${at}: until must be a day not before first`);
  return out;
}

export function planProblems(plan) {
  if (!isObject(plan)) return ['the plan must be a JSON object'];
  const out = Object.keys(plan).filter((k) => !PLAN_KEYS.includes(k)).map((k) => `${k} is not known`);
  if (!/^[A-Z]{3}$/.test(plan.currency ?? '')) out.push('currency must be a three-letter code: one plan, one currency');
  if (![0, 2, 3].includes(decimalsOf(plan))) out.push('decimals must be 0, 2 or 3');
  if (!isDay(plan.start)) out.push('start must be the first day of the forecast, as YYYY-MM-DD');
  out.push(...specProblems(plan.bank));
  if (!Array.isArray(plan.lines) || !plan.lines.length) return [...out, 'lines is empty: a forecast with no money moving says nothing'];
  const seen = new Set();
  return [...out, ...plan.lines.flatMap((l) => lineProblems(l, plan, seen))];
}

function occurrences(line, start, end) {
  const out = [];
  const step = EVERY[line.every ?? 'once'];
  for (let n = 0, day = step(line.first, 0); day !== null && day <= end && !(line.until && day > line.until); n += 1, day = step(line.first, n)) {
    if (day >= start) out.push(day);
  }
  return out;
}

/** `opening` is what openingBalance() returned. The plan must have no problems. */
export function buildForecast(plan, opening, weeks) {
  const decimals = decimalsOf(plan);
  const money = (n) => fromMinor(n, decimals);
  const end = addDays(plan.start, 7 * weeks - 1);
  const moves = plan.lines.flatMap((line) => occurrences(line, plan.start, end).map((date) => ({
    line: line.id, name: line.name, date, amount: toMinor(line.amount, decimals) * (line.direction === 'in' ? 1 : -1), driver: line.driver,
  }))).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const out = [];
  let balance = opening.minor;
  for (let i = 0; i < weeks; i += 1) {
    const [from, to] = [addDays(plan.start, 7 * i), addDays(plan.start, 7 * i + 6)];
    const items = moves.filter((m) => m.date >= from && m.date <= to);
    const receipts = items.reduce((s, m) => s + Math.max(m.amount, 0), 0);
    const payments = items.reduce((s, m) => s + Math.max(-m.amount, 0), 0);
    const closing = balance + receipts - payments;
    out.push({ week: i + 1, start: from, end: to, opening: money(balance), receipts: money(receipts), payments: money(payments), closing: money(closing), items: items.map((m) => ({ ...m, amount: money(m.amount) })) });
    balance = closing;
  }
  const used = new Set(moves.map((m) => m.line));
  const notes = plan.lines.filter((l) => !used.has(l.id)).map((l) => `${l.id} moves no money between ${plan.start} and ${end}`);
  if (opening.assumed) notes.push(opening.assumed);
  if (opening.later) notes.push(`the bank export also holds entries from ${plan.start} on (${opening.later}): they are not in the opening balance, so they must be lines of the plan`);
  return { forecast: { format: FORMAT, currency: plan.currency, decimals, bank: plan.bank, openingDate: opening.date, weeks: out }, notes };
}

/* ----------------------------------------------------------------- check */

function readWeek(w, i, decimals) {
  const label = `week ${isObject(w) && Number.isInteger(w.week) ? w.week : i + 1}`;
  if (!isObject(w) || !Array.isArray(w.items)) return { label, problems: ['must be an object with items'] };
  const n = Object.fromEntries(['opening', 'receipts', 'payments', 'closing'].map((k) => [k, toMinor(w[k], decimals)]));
  const problems = Object.entries(n).filter(([, v]) => v === null).map(([k]) => `${k} is not an amount with at most ${decimals} decimals`);
  if (w.week !== i + 1) problems.push(`is in place ${i + 1}: the weeks must be numbered 1, 2, 3 and so on`);
  for (const k of ['start', 'end']) if (!isDay(w[k])) problems.push(`${k} is not a day as YYYY-MM-DD`);
  return { label, w, n, problems };
}

function itemProblems(item, w, decimals) {
  const at = `the line ${JSON.stringify(item?.line ?? item?.name ?? '?')}`;
  if (!isObject(item)) return ['a line is not an object'];
  const out = [];
  if (!filled(item.driver)) out.push(`${at} has no driver: nobody can say why this money moves`);
  if (toMinor(item.amount, decimals) === null) out.push(`${at} has no readable amount`);
  if (!isDay(item.date) || item.date < w.start || item.date > w.end) out.push(`${at} is dated ${item.date}, outside the week`);
  return out;
}

function weekFindings({ w, n }, previous, decimals) {
  const money = (v) => fromMinor(v, decimals);
  const out = w.items.flatMap((it) => itemProblems(it, w, decimals));
  const amounts = w.items.map((it) => toMinor(it?.amount, decimals) ?? 0);
  const sums = { receipts: amounts.reduce((s, a) => s + Math.max(a, 0), 0), payments: amounts.reduce((s, a) => s + Math.max(-a, 0), 0) };
  for (const [k, sum] of Object.entries(sums)) if (n[k] !== sum) out.push(`${k} says ${money(n[k])}, its lines add up to ${money(sum)}`);
  if (n.closing !== n.opening + n.receipts - n.payments) out.push(`closes at ${money(n.closing)}, but ${money(n.opening)} + ${money(n.receipts)} - ${money(n.payments)} is ${money(n.opening + n.receipts - n.payments)}`);
  if (daysBetween(w.start, w.end) !== 6) out.push(`runs from ${w.start} to ${w.end}, which is not seven days`);
  if (previous) {
    if (n.opening !== previous.n.closing) out.push(`opens at ${money(n.opening)}, but ${previous.label} closes at ${money(previous.n.closing)}`);
    if (w.start !== addDays(previous.w.end, 1)) out.push(`starts on ${w.start}, but ${previous.label} ends on ${previous.w.end}`);
  }
  return out;
}

/** How far receipts may fall, in tenths of a percent, before a week closes below zero. null: no such point. */
function receiptsMargin(weeks) {
  let received = 0;
  let worst = null;
  for (const { n, label } of weeks) {
    received += n.receipts;
    if (n.closing < 0) return { permille: 0, week: label };
    if (received <= 0 || n.closing > received) continue;
    const permille = Math.floor((n.closing / received) * 1000);
    if (worst === null || permille < worst.permille) worst = { permille, week: label };
  }
  return worst;
}

/** `opening` may hold an error; `tolerance` is an amount in the currency, or undefined. */
export function checkForecast(doc, opening, { tolerance } = {}) {
  const empty = { findings: [], unmeasured: [], signals: [], figures: null };
  if (!isObject(doc) || doc.format !== FORMAT) return { ...empty, unmeasured: [`the file is not a ${FORMAT} forecast`] };
  const decimals = decimalsOf(doc);
  if (!Array.isArray(doc.weeks) || !doc.weeks.length) return { ...empty, unmeasured: ['the forecast has no weeks'] };
  const weeks = doc.weeks.map((w, i) => readWeek(w, i, decimals));
  const broken = weeks.flatMap((x) => x.problems.map((message) => ({ week: x.label, message })));
  if (broken.length) return { ...empty, findings: broken };
  const money = (v) => fromMinor(v, decimals);
  const findings = weeks.flatMap((x, i) => weekFindings(x, weeks[i - 1], decimals).map((message) => ({ week: x.label, message })));
  const unmeasured = [];
  if (opening.error) unmeasured.push(opening.error);
  else if (opening.minor !== weeks[0].n.opening) {
    const [gap, limit] = [Math.abs(opening.minor - weeks[0].n.opening), toMinor(tolerance, decimals)];
    const says = `opens at ${money(weeks[0].n.opening)}, the bank shows ${money(opening.minor)} on ${opening.date}`;
    if (limit === null || limit < 0) unmeasured.push(`week 1 ${says}: how large a difference do you accept? (set finance.tolerances.bankBalance in .emberdoor/config.json)`);
    else if (gap > limit) findings.push({ week: 'week 1', message: `${says}: ${money(gap)} apart, the limit is ${money(limit)}` });
  }
  const signals = weeks.filter((x) => x.n.closing < 0).map((x) => ({ signal: 'negative-week', week: x.w.week, ends: x.w.end, closing: money(x.n.closing) }));
  const low = weeks.reduce((a, b) => (b.n.closing < a.n.closing ? b : a));
  return { findings, unmeasured, signals, figures: { weeks: weeks.length, currency: doc.currency, lowest: { week: low.w.week, ends: low.w.end, closing: money(low.n.closing) }, margin: receiptsMargin(weeks) } };
}
