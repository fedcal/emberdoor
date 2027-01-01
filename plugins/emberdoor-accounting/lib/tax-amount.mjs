/**
 * The tax amount of a planned invoice against its circumstances, its net and its rate. Node standard
 * library only.
 *
 *   compareTax(row, said, { noTaxWhen, usable, tolerance })
 *     { finding } | { unmeasured } | { uncompared } | { rateWithoutTax } | { tolerated } | {}
 *
 * The product is worked out in whole numbers and never rounded. How tax is rounded is national law, and a
 * single rounding, whichever way, moves it by less than one smallest unit: that much always passes. When
 * tax is rounded line by line the sum can be further away, and `tolerance` is how far somebody accepts.
 */

import { formatAmount, parseAmount, size } from './amount.mjs';
import { kernel } from './kernel.mjs';

const RATE = /^(\d+)(?:\.(\d+))?$/;
const ONE_UNIT = 1n;
const LIMIT = /^(\d{1,30})(?:\.(\d{1,30}))?$/;

/** The accepted difference in units of one currency. What that currency cannot show is dropped, so 0.20 is nothing in yen. */
function limitOf(tolerance, decimals) {
  if (tolerance === undefined) return ONE_UNIT;
  const m = LIMIT.exec(String(tolerance).trim());
  if (!m) return null;
  const units = BigInt(m[1] + (m[2] ?? '').slice(0, decimals).padEnd(decimals, '0'));
  return units > ONE_UNIT ? units : ONE_UNIT;
}

/** Units of tax times `scale`, so that nothing is divided. */
function product(net, taxRate) {
  const m = RATE.exec(String(taxRate).trim());
  return m && { exact: net * BigInt(m[1] + (m[2] ?? '')), scale: 100n * 10n ** BigInt((m[2] ?? '').length) };
}

const nearest = ({ exact, scale }) => (exact < 0n ? -1n : 1n) * ((2n * size(exact) + scale) / (2n * scale));

export function compareTax(row, said, { noTaxWhen, usable, tolerance }) {
  const [tax, net] = [parseAmount(row.tax, row.decimals), parseAmount(row.net, row.decimals)];
  if (tax === null || net === null) return {}; // the check of the register reports it
  const say = (units) => formatAmount(units, row.decimals);
  const none = (noTaxWhen?.whenAny ?? []).filter((c) => said.includes(c));
  if (none.length && tax === 0n) return kernel.isFilled(row.taxRate) && /[1-9]/.test(String(row.taxRate)) ? { rateWithoutTax: true } : {};
  if (none.length) return { finding: { rule: 'tax-where-none-is-due', message: `tax is ${say(tax)}, and circumstances says ${none.join(', ')}`, why: `One of the two is wrong. ${noTaxWhen.article}: ${noTaxWhen.rule}` } };
  const due = usable ? product(net, row.taxRate) : null;
  if (!due) return kernel.isFilled(row.taxRate) && !usable ? { uncompared: true } : {};
  const accepted = limitOf(tolerance, row.decimals);
  if (accepted === null) return { unmeasured: 'accounting.tolerances.invoiceTax is not an amount such as "0.05", so tax was not compared with net and rate' };
  const off = size(tax * due.scale - due.exact);
  if (off <= ONE_UNIT * due.scale) return {};
  if (off <= accepted * due.scale) return { tolerated: true };
  return { finding: { rule: 'tax-differs-from-rate', message: `tax is ${say(tax)}, and ${kernel.brief(row.taxRate)} percent of ${say(net)} is ${say(nearest(due))}`, why: 'If tax is rounded line by line, say how far it may be in accounting.tolerances.invoiceTax' } };
}
