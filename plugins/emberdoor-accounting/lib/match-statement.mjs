/** One account of one period against the export of its bank. Node standard library only. */
import fs from 'node:fs';
import path from 'node:path';

import { formatAmount } from './amount.mjs';
import { matchLines, readLines, specProblems } from './bank-lines.mjs';
import { codeOf, configName } from './books.mjs';
import { checkJournal } from './checks.mjs';
import { readable } from './journal.mjs';
import { kernel } from './kernel.mjs';
import { matchPaper } from './papers.mjs';

const BOUNDARY = 'This finds lines that go together by amount and day. It does not say that the account is reconciled: check-close compares the balance.';
/** They carry a balance over: no payment stands behind them. */
const NO_PAYMENT = ['opening', 'closing'];
const same = (a, b) => kernel.normal(String(a)) === kernel.normal(String(b));

/** The lines of the account inside the period; `skipped` are the openings and closings. */
function insideOf(entries, account, period) {
  const mine = [...entries.values()].filter((e) => e.date >= period.first && e.date <= period.last && readable(e) && e.lines.some((l) => same(l.account, account)));
  const paid = mine.filter((e) => !NO_PAYMENT.includes(e.kind));
  return { skipped: mine.length - paid.length, lines: paid.flatMap((e) => e.lines.filter((l) => same(l.account, account)).map((l) => ({ entry: e.number, date: e.date, units: l.debit - l.credit, text: l.description ?? '' }))) };
}

function readFile(root, file) {
  try { return { text: fs.readFileSync(path.resolve(root, file), 'utf8') }; } catch (e) { return { error: `${kernel.brief(file)} cannot be read (${e.code ?? e.message})` }; }
}

export function matchStatement(root, periodId, { account: code, file, on } = {}) {
  const { report: first, books, journal } = checkJournal(root, { on });
  const report = { ...first, notes: [], says: [], boundaries: [BOUNDARY] };
  const stop = (...unmeasured) => ({ ...report, unmeasured: [...report.unmeasured, ...unmeasured] });
  if (!code || !file) return stop('which account, and which export? (--account <code> --file <export.csv>)');
  if (codeOf(first) !== 0) return { ...report, notes: ['The journal comes first: nothing was compared.'] };
  const period = books.rows['accounting-periods'].find((p) => same(p.id, periodId));
  const account = books.rows['chart-of-accounts'].find((a) => same(a.id, code));
  if (!period || !account) return stop(...(period ? [] : [`${kernel.brief(periodId)} is not in the register accounting-periods`]), ...(account ? [] : [`${kernel.brief(code)} is not in the chart of accounts`]));
  const spec = kernel.config(root).accounting?.statements?.[account.id];
  const asked = specProblems(spec);
  if (asked.length) return stop(...asked.map((q) => `${q} (set accounting.statements.${kernel.brief(account.id)} in ${configName(root)})`));
  if (spec.currency !== books.money.currency) return stop(`the account is in ${spec.currency} and the books are in ${books.money.currency}: nothing was converted, so nothing was compared`);
  const { text, error } = readFile(root, file);
  const read = error ? { error } : readLines(text, spec, books.money.decimals, `accounting.statements.${account.id}`);
  if (read.error) return stop(read.error);
  const outside = read.lines.filter((l) => l.date >= period.first && l.date <= period.last);
  const inside = insideOf(journal.entries, account.id, period);
  if (!outside.length) return stop(`no line of the statement is dated from ${period.first} to ${period.last}`);
  const found = matchLines(outside, inside.lines, spec.matchDays);
  const say = (u) => `${kernel.brief(formatAmount(u, books.money.decimals))} ${books.money.currency}`;
  const maybe = (l) => (l.could.length ? `, may be one of ${l.could.length}` : '');
  return {
    ...report,
    notes: [
      `${outside.length} lines on the statement, ${inside.lines.length} in the journal, ${found.pairs.length} found each other.`,
      ...found.outside.map((l) => `not in the journal: row ${l.line}, ${l.date}, ${say(l.units)}${maybe(l)}`),
      ...found.inside.map((l) => `not on the statement: entry ${kernel.brief(l.entry)}, ${l.date}, ${say(l.units)}${maybe(l)}`),
      ...(read.lines.length > outside.length ? [`${read.lines.length - outside.length} lines of the export are dated outside the period and were left out.`] : []),
      ...(inside.skipped ? [`${inside.skipped} opening or closing entries were left out: no payment stands behind them.`] : []),
      ...(read.assumed ? [`note: ${read.assumed}`] : []),
    ],
    paper: () => matchPaper(root, { period, account, statement: path.relative(root, path.resolve(root, file)), money: books.money, matched: found.pairs.length, days: spec.matchDays, assumed: read.assumed, ...found }),
  };
}
