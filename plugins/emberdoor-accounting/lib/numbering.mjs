/**
 * Is a series of invoice numbers without a hole? Node standard library only.
 *
 *   numberGaps(rows)   { findings, unmeasured }
 *
 * The counter of a number is found by looking, never by a format somebody has to set: the numbers of one
 * series are cut into digits and the text between them, and the counter is the one group of digits that
 * changes. A group that is the year of the invoice starts a count of its own. When two groups change, which
 * of them counts is not guessed.
 */

import { kernel } from './kernel.mjs';

const MAX_DIGITS = 30;
const MAX_HOLES = 20;
const cut = (number) => kernel.normal(String(number)).split(/(\d+)/);
const isYear = (digits, date) => digits === date.slice(0, 4) || digits === date.slice(2, 4);

/** { shape, year, digits } of one number: the text around the digits, the year in it and the other groups. */
function parts(row) {
  const pieces = cut(row.number);
  const groups = pieces.filter((_, i) => i % 2 === 1);
  const yearAt = groups.length > 1 ? groups.findIndex((g) => isYear(g, String(row.plannedOn))) : -1;
  return {
    row, year: yearAt === -1 ? '' : groups[yearAt], digits: groups.filter((_, i) => i !== yearAt),
    shape: JSON.stringify([pieces.filter((_, i) => i % 2 === 0), yearAt]),
  };
}

/** By number, never by issuer: the issuer can be a person. */
const name = (row) => `the series of invoice ${kernel.brief(row.number)}${kernel.isFilled(row.series) ? `, series ${kernel.brief(row.series)}` : ''}`;

function holes(sorted) {
  return sorted.slice(1).flatMap((n, i) => {
    const [from, to] = [sorted[i] + 1n, n - 1n];
    return to < from ? [] : [from === to ? `${from}` : `${from} to ${to}`];
  });
}

/** One count: the same issuer, series, text around the digits, and year. */
function oneCount(list) {
  const { row, year } = list[0];
  const where = `${name(row)}${year ? `, year ${year}` : ''}`;
  const wide = list[0].digits.length;
  const changing = Array.from({ length: wide }, (_, i) => i).filter((i) => new Set(list.map((p) => p.digits[i])).size > 1);
  if (new Set(list.map((p) => p.digits.join('/'))).size < 2) return {};
  if (changing.length > 1) return { unmeasured: `${where}: more than one part of the numbers changes (${kernel.brief(row.number)}, ${kernel.brief(list.at(-1).row.number)}), so nobody can see here which one counts. Put what is not the counter in the field series` };
  const values = list.map((p) => p.digits[changing[0]]);
  if (values.some((v) => v.length > MAX_DIGITS)) return { unmeasured: `${where}: a number has more than ${MAX_DIGITS} digits` };
  const sorted = [...new Set(values.map(BigInt))].sort((a, b) => (a < b ? -1 : 1));
  const missing = holes(sorted);
  if (!missing.length) return {};
  const said = `${missing.slice(0, MAX_HOLES).join(', ')}${missing.length > MAX_HOLES ? ` and ${missing.length - MAX_HOLES} more` : ''}`;
  return { finding: { at: where, rule: 'number-gap', message: `the count goes from ${sorted[0]} to ${sorted.at(-1)}, and ${said} is not here`, why: 'The numbers of a series follow each other. Find the missing one, or write down why it was never used' } };
}

export function numberGaps(rows) {
  const usable = rows.filter((r) => kernel.isFilled(r.issuer) && kernel.isFilled(r.number) && kernel.isDate(r.plannedOn));
  const noDigits = usable.filter((r) => !/\d/.test(String(r.number)));
  const counts = Map.groupBy(usable.filter((r) => /\d/.test(String(r.number))).map(parts), (p) => JSON.stringify([kernel.normal(p.row.issuer).toLowerCase(), kernel.normal(p.row.series ?? ''), p.shape, p.digits.length, p.year]));
  const found = [...counts.values()].map(oneCount);
  return {
    findings: found.flatMap((f) => f.finding ?? []),
    unmeasured: [...found.flatMap((f) => f.unmeasured ?? []), ...noDigits.map((r) => `invoice ${kernel.brief(r.number)}: the number has no digits, so it counts nothing`)],
  };
}
