/**
 * The questions about planned invoices that the engine of the registers does not answer. Node standard
 * library only.
 *
 *   invoiceFindings(rows)   { findings, added }. `added` is how many rows were added up.
 */

import { DECIMALS, formatAmount, parseAmount } from './amount.mjs';
import { kernel } from './kernel.mjs';

const at = (r) => `invoice ${kernel.brief(r.number)}  ${kernel.brief(r.id)}`;

/** "22", "22.0" and "022.00" are one rate. */
function rateOf(value) {
  if (!kernel.isFilled(value)) return null;
  const [whole, part = ''] = String(value).trim().split('.');
  let [start, end] = [0, part.length];
  while (start < whole.length - 1 && whole[start] === '0') start += 1;
  while (end > 0 && part[end - 1] === '0') end -= 1;
  return `${whole.slice(start)}.${part.slice(0, end)}`;
}

/** Two texts that a person reads as one: other widths of a letter, and characters nobody sees, do not count. */
const asRead = (v) => (typeof v === 'string' ? kernel.normal(v.normalize('NFKC').replace(/[\p{Cf}\p{Cc}]/gu, '')) : v);

/**
 * Two rows for one invoice number and one rate. A field left out counts as a value here: the rule
 * same-number-twice of the register skips such a row. What that rule reports is not said again.
 */
function sameNumber(rows) {
  const first = new Map();
  const reported = new Set();
  return rows.filter((r) => kernel.isFilled(r.issuer) && kernel.isFilled(r.number)).flatMap((r) => {
    const parts = [r.issuer, kernel.isFilled(r.series) ? r.series : null, r.number];
    const key = JSON.stringify([...parts.map(asRead), rateOf(r.taxRate)]);
    const written = JSON.stringify([...parts, r.taxRate ?? null].map((v) => kernel.normal(v)));
    const byEngine = kernel.isFilled(r.series) && kernel.isFilled(r.taxRate) && reported.has(written);
    reported.add(written);
    if (!first.has(key)) { first.set(key, r); return []; }
    if (byEngine) return [];
    return [{ at: at(r), rule: 'same-number-twice', message: `row ${kernel.brief(first.get(key).id)} has the same issuer, series, number and rate`, why: 'One number belongs to one invoice. An invoice with several rates has one row for each, with the rate on it.' }];
  });
}

const RULE_READS = ['0', '0.0', '0.00', '0.000'];

function amounts(r) {
  if (!DECIMALS.includes(r.decimals)) return { findings: [{ at: at(r), rule: 'unreadable-amount', message: `decimals is ${kernel.show(r.decimals)}, and it must be ${DECIMALS.join(', ')}`, why: 'Nothing is rounded or guessed, so this row was not added up.' }], added: 0 };
  const [net, tax, total] = ['net', 'tax', 'total'].map((k) => parseAmount(r[k], r.decimals));
  const currency = kernel.brief(r.currency);
  const show = (u) => kernel.brief(formatAmount(u, r.decimals));
  if ([net, tax, total].includes(null)) return { findings: [{ at: at(r), rule: 'unreadable-amount', message: `net, tax or total is not an amount in ${currency} with at most ${r.decimals} decimals`, why: 'Nothing is rounded or guessed.' }], added: 0 };
  const unsaid = tax === 0n && !kernel.isFilled(r.taxNote) && !RULE_READS.includes(kernel.normal(r.tax));
  return {
    findings: [
      ...(net + tax === total ? [] : [{ at: at(r), rule: 'total-does-not-add-up', message: `net and tax make ${show(net + tax)}, the total says ${show(total)} ${currency}`, why: 'The customer pays the total.' }]),
      ...(unsaid ? [{ at: at(r), rule: 'no-tax-without-reason', message: `tax ${kernel.show(r.tax)} is nothing, and taxNote is empty`, why: 'This plugin asks for the reason when there is no tax.' }] : []),
    ],
    added: 1,
  };
}

export function invoiceFindings(rows) {
  const each = rows.map(amounts);
  return { findings: [...each.flatMap((e) => e.findings), ...sameNumber(rows)], added: each.reduce((n, e) => n + e.added, 0) };
}
