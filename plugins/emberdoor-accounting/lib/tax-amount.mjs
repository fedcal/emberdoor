/**
 * The tax amount of a planned invoice against its circumstances, its net and its rate. Node standard
 * library only.
 *
 *   compareTax(row, said, { noTaxWhen, usable, tolerance })   { finding } | { unmeasured } | { uncompared } | {}
 *
 * The product is worked out in whole numbers and never rounded. How tax is rounded is national law, and a
 * single rounding, whichever way, moves it by less than one smallest unit: that much always passes. When
 * tax is rounded line by line the sum can be further away, and `tolerance` is how far somebody accepts.
 */

import { formatAmount, parseAmount, size } from './amount.mjs';
import { kernel } from './kernel.mjs';

const RATE = /^(\d+)(?:\.(\d+))?$/;
const ONE_UNIT = 1n;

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
  if (none.length) return tax === 0n ? {} : { finding: { rule: 'tax-where-none-is-due', message: `tax is ${say(tax)}, and circumstances says ${none.join(', ')}`, why: `One of the two is wrong. ${noTaxWhen.article}: ${noTaxWhen.rule}` } };
  const due = usable ? product(net, row.taxRate) : null;
  if (!due) return kernel.isFilled(row.taxRate) && !usable ? { uncompared: true } : {};
  const accepted = tolerance === undefined ? ONE_UNIT : parseAmount(String(tolerance), row.decimals);
  if (accepted === null || accepted < 0n) return { unmeasured: 'accounting.tolerances.invoiceTax is not an amount in the currency of the invoices, so tax was not compared with net and rate' };
  if (size(tax * due.scale - due.exact) <= (accepted > ONE_UNIT ? accepted : ONE_UNIT) * due.scale) return {};
  return { finding: { rule: 'tax-differs-from-rate', message: `tax is ${say(tax)}, and ${kernel.brief(row.taxRate)} percent of ${say(net)} is ${say(nearest(due))}`, why: 'If tax is rounded line by line, say how far it may be in accounting.tolerances.invoiceTax' } };
}
