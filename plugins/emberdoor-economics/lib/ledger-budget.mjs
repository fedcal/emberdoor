/**
 * The ledger against the budget, line by line. Node standard library only.
 *
 *   reconcile(books, { period, tolerance })   { findings, unmeasured, notes }
 *   varianceRows(books, period)               [{ line, planned, ledger, off, kind }] in minor units, for a month that reconciles
 *
 * Two questions, kept apart. Does the budget report show what the ledger holds? A difference is a finding.
 * Was more spent than planned? That is news, not a mistake: it is printed as a note.
 */

import { kernel } from './kernel-live.mjs';
import { movement } from './ledger.mjs';
import { fromMinor, toMinor } from './money.mjs';

const RESULT = ['income', 'expense'];

function kindOf(row, chart) {
  const codes = row.accounts.map((c) => String(c).trim());
  const unknown = codes.filter((c) => !chart.has(c));
  const kinds = [...new Set(codes.filter((c) => chart.has(c)).map((c) => chart.get(c)))];
  if (unknown.length) return { problem: { rule: 'account-not-in-chart', message: `${unknown.map((c) => kernel.brief(c)).join(', ')} is not in the chart of accounts`, why: 'The total of an account that does not exist is never complete' } };
  if (kinds.length !== 1 || !RESULT.includes(kinds[0])) return { problem: { rule: 'accounts-of-two-kinds', message: `its accounts are ${kinds.join(' and ')}`, why: 'A budget line holds income accounts or expense accounts, never both and nothing else' } };
  return { codes, kind: kinds[0] };
}

function oneLine(row, { chart, moves, money }, tolerance) {
  const at = `${row.period}  ${kernel.brief(row.line)}`;
  const say = (n) => `${fromMinor(n, money.decimals)} ${money.currency}`;
  const { problem, codes, kind } = kindOf(row, chart);
  if (problem) return { findings: [{ at, ...problem }] };
  const [budgeted, reported] = [toMinor(row.budgeted, money.decimals), toMinor(row.reportedActual, money.decimals)];
  if (budgeted === null || reported === null) return { unmeasured: [`${at}: an amount has more decimals than ${money.currency}, and nothing is rounded here`] };
  const got = movement(moves, codes, row.period);
  if (!got.lines && row.nothingBooked !== true) return { unmeasured: [`${at}: the ledger total is missing, because the journal has no entry on ${codes.map((c) => kernel.brief(c)).join(', ')} in ${row.period}. If that is right, say nothingBooked`] };
  const ledger = kind === 'income' ? 0 - got.units : got.units;
  const off = Math.abs(ledger - reported);
  const news = `${at}: planned ${say(budgeted)}, ledger ${say(ledger)}, ${ledger === budgeted ? 'as planned' : `${say(Math.abs(ledger - budgeted))} ${ledger > budgeted ? 'more' : 'less'} than planned`}.`;
  if (off && tolerance === null) return { unmeasured: [`${at}: the report shows ${say(reported)} and the ledger ${say(ledger)}. How large a difference do you accept? (set finance.tolerances.ledgerBudget)`], notes: [news] };
  return {
    notes: [news, ...(off && off <= tolerance ? [`${at}: the report and the ledger differ by ${say(off)}, inside the limit you chose.`] : [])],
    findings: [
      ...(off > (tolerance ?? 0) ? [{ at, rule: 'report-differs-from-ledger', message: `the report shows ${say(reported)} and the ledger ${say(ledger)}: ${say(off)} apart`, why: 'Look for a cost paid and not booked, or booked in another month or account' }] : []),
      ...(got.lines && row.nothingBooked === true ? [{ at, rule: 'something-is-booked', message: `nothingBooked is true, and the journal has ${got.lines} ${got.lines === 1 ? 'line' : 'lines'}`, why: 'Take the mark away' }] : []),
    ],
  };
}

/** Costs in the ledger that no line of the month holds, and accounts that two lines hold. */
function coverage(rows, { chart, moves }, periods) {
  return periods.flatMap((period) => {
    const held = rows.filter((r) => r.period === period).flatMap((r) => r.accounts.map((c) => String(c).trim()));
    const twice = [...new Set(held.filter((c, i) => held.indexOf(c) !== i))];
    const loose = [...chart].filter(([code, kind]) => kind === 'expense' && !held.includes(code) && movement(moves, [code], period).lines).map(([code]) => code);
    return [
      ...twice.map((c) => ({ at: `${period}  account ${kernel.brief(c)}`, rule: 'account-in-two-lines', message: 'more than one budget line holds it', why: 'The same cost would be counted twice' })),
      ...loose.map((c) => ({ at: `${period}  account ${kernel.brief(c)}`, rule: 'cost-without-a-budget-line', message: 'the ledger has costs on it, and no budget line holds it', why: 'A report without it shows less than was spent' })),
    ];
  });
}

/** Income that no line of the month holds: a note, because a budget for costs alone is a choice. */
function incomeOutside(rows, { chart, moves }, periods) {
  return periods.flatMap((period) => {
    const held = rows.filter((r) => r.period === period).flatMap((r) => r.accounts.map((c) => String(c).trim()));
    return [...chart].filter(([code, kind]) => kind === 'income' && !held.includes(code) && movement(moves, [code], period).lines)
      .map(([code]) => `${period}  account ${kernel.brief(code)}: the ledger has income on it, and no budget line holds it. The report does not show it.`);
  });
}

export function reconcile(books, { period, tolerance }) {
  const rows = books.rows['budget-lines'].filter((r) => !period || r.period === period);
  if (!rows.length) return { findings: [], unmeasured: [`no budget line${period ? ` for ${kernel.brief(period)}` : ''}, so there is nothing to compare the ledger with`], notes: [] };
  const each = rows.map((r) => oneLine(r, books, tolerance));
  const all = (name) => each.flatMap((e) => e[name] ?? []);
  const periods = [...new Set(rows.map((r) => r.period))];
  return { findings: [...all('findings'), ...coverage(rows, books, periods)], unmeasured: all('unmeasured'), notes: [...all('notes'), ...incomeOutside(rows, books, periods)] };
}

export function varianceRows({ rows, chart, moves, money }, period) {
  return rows['budget-lines'].filter((r) => r.period === period).map((row) => {
    const { codes, kind } = kindOf(row, chart);
    const { units } = movement(moves, codes, period);
    const [planned, ledger] = [toMinor(row.budgeted, money.decimals), kind === 'income' ? 0 - units : units];
    return { line: row.line, kind, planned, ledger, off: ledger - planned };
  });
}
