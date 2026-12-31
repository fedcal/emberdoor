/**
 * Cut-off and accruals: is each invoice in the months it belongs to? Node standard library only.
 *
 *   cutoff(books, on)   { findings, unmeasured, notes }
 *
 * It adds up, month by month, what the entries of one invoice do to the income and expense accounts. An
 * accrual and its reversal cancel out by themselves, so any way of booking them passes. How an amount is
 * split over several months is a policy, and it is not judged here.
 */

import { kernel } from './kernel-live.mjs';
import { addMonths, fromMinor, toMinor } from './money.mjs';

const RESULT = ['income', 'expense'];
const monthOf = (day) => day.slice(0, 7);

function monthsBetween(from, to) {
  const out = [];
  for (let m = `${monthOf(from)}-01`; m <= to; m = addMonths(m, 1)) out.push(monthOf(m));
  return out;
}

/** Month -> what these entries do to the result accounts: a cost for a received invoice, income for an issued one. */
function byMonth(entries, { moves, chart }, direction) {
  const mine = moves.filter((m) => entries.includes(m.entry) && RESULT.includes(chart.get(m.account)));
  return mine.reduce((sums, m) => new Map([...sums, [monthOf(m.date), (sums.get(monthOf(m.date)) ?? 0) + (direction === 'issued' ? 0 - m.units : m.units)]]), new Map());
}

function oneInvoice(row, books, on) {
  const { money, moves } = books;
  const at = kernel.brief(row.id);
  const say = (n) => `${fromMinor(n, money.decimals)} ${money.currency}`;
  const net = toMinor(row.net, money.decimals);
  if (net === null) return { unmeasured: [`${at}: net has more decimals than ${money.currency}, and nothing is rounded here`] };
  if (!kernel.isDate(row.serviceFrom) || !kernel.isDate(row.serviceTo) || row.serviceTo < row.serviceFrom) return {}; // the register check reports it
  const service = monthsBetween(row.serviceFrom, row.serviceTo);
  const ended = service.filter((m) => m < monthOf(on));
  const entries = (row.entries ?? []).map((e) => String(e).trim());
  const absent = entries.filter((e) => !moves.some((m) => m.entry === e));
  if (absent.length) return { findings: [{ at, rule: 'entry-not-in-journal', message: `${absent.map((e) => kernel.brief(e)).join(', ')} is not in the journal`, why: 'Its month cannot be compared until the entry is found' }] };
  if (!ended.length && !entries.length) return { later: true };
  const booked = [...byMonth(entries, books, row.direction)].filter(([, units]) => units !== 0).sort(([a], [b]) => (a < b ? -1 : 1));
  const span = service.length === 1 ? service[0] : `${service[0]} to ${service.at(-1)}`;
  const total = booked.reduce((n, [, units]) => n + units, 0);
  const empty = ended.filter((m) => !booked.some(([month]) => month === m));
  const spread = !row.inOneMonth || !booked.some(([m]) => service.includes(m));
  return { findings: [
    ...booked.filter(([m]) => !service.includes(m)).map(([m, units]) => ({ at, rule: 'wrong-period', message: `${say(units)} is booked in ${m}, and it belongs to ${span}`, why: 'The result of both months is wrong. Ask your accountant how to correct it: a closed month is not changed' })),
    ...(spread ? empty.map((m) => ({ at, rule: 'nothing-in-its-month', message: `${m} has ended, and none of the ${say(net)} is booked in it`, why: 'When the invoice comes later, an accrual holds its place' })) : []),
    ...(service.every((m) => ended.includes(m)) && booked.length && total !== net ? [{ at, rule: 'amount-differs', message: `the entries add up to ${say(total)}, and the invoice is ${say(net)}`, why: 'An accrual may not have been reversed, or an entry is missing in the list' }] : []),
  ] };
}

export function cutoff(books, on) {
  const rows = books.rows['period-costs'];
  if (!rows.length) return { findings: [], unmeasured: ['no invoice is in the list, so no month was compared'], notes: [] };
  const each = rows.map((r) => oneInvoice(r, books, on));
  const kept = rows.filter((r) => r.inOneMonth);
  const later = each.filter((e) => e.later).length;
  const compared = rows.length - later;
  return {
    findings: each.flatMap((e) => e.findings ?? []), unmeasured: [...each.flatMap((e) => e.unmeasured ?? []), ...(compared ? [] : ['no month of any invoice in the list has ended, and nothing is booked, so nothing was compared'])],
    notes: [`${compared} ${compared === 1 ? 'invoice' : 'invoices'} compared${later ? `, ${later} not yet: no month of it has ended` : ''}.`, ...kept.map((r) => `${kernel.brief(r.id)}: kept in one month by a decision that is written in its row.`)],
  };
}
