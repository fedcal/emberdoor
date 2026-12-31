/**
 * The checks that need a tax pack, as functions. Node standard library only. Each returns a report whose
 * exit code is in books.mjs.
 */

import { openBooks } from './books.mjs';
import { checkInvoiceIntents } from './checks.mjs';
import { ruleFindings } from './invoice-rules.mjs';
import { formatFindings, statusFindings } from './issuing.mjs';
import { kernel } from './kernel.mjs';
import { nexusFindings } from './nexus.mjs';
import { chainFindings, roadmapNotes } from './records-chain.mjs';
import { openTaxPack } from './tax-packs.mjs';

const LIMIT = 'This compares your rows with a list copied from the law. It does not say that an invoice is valid, that the tax is right or that anything was issued: that is for your accountant.';

const join = (report, more) => ({
  ...report,
  findings: [...report.findings, ...(more.findings ?? [])],
  unmeasured: [...report.unmeasured, ...(more.unmeasured ?? [])],
  notes: [...report.notes, ...(more.notes ?? [])],
  notices: [...new Set([...report.notices, ...(more.notices ?? [])])],
});

/** Which list was used, when its sources were read, and who read the list. */
function usedPack({ pack, data, name }) {
  const days = pack.sources.map((s) => s.checkedOn).sort();
  return [
    `Compared with the tax pack ${pack.id} (${name}). Its sources were read on ${days[0]}${days.at(-1) === days[0] ? '' : ` to ${days.at(-1)}`}.`,
    ...(data.professionalReading?.[pack.id] ? [data.professionalReading[pack.id]] : []),
  ];
}

function ratesNote(names, n) {
  if (!n) return [];
  return [n > 1 ? `Your table holds rates of ${names}, and a rate of any of them was accepted: which country's rate a sale needs was not compared.` : `Your table holds rates of ${names}. Whether that is the right Member State for the sale was not compared.`];
}

/** The table of rates, when the project keeps one. */
function readRates(root, jurisdiction, on) {
  const { report, rows } = openBooks(root, { need: [], may: ['tax-rates'], on, money: false });
  const code = jurisdiction.replace(/-tax$/, '');
  const mine = rows['tax-rates'].filter((r) => code === 'eu' || r.jurisdiction === code);
  // The EU list does not say in which country the seller is, so the rates of every country in the table pass.
  const countries = [...new Set(mine.map((r) => String(r.jurisdiction)))].sort();
  return { report, rates: mine, mixed: code === 'eu' ? ratesNote(countries.map((c) => kernel.brief(c)).join(', '), countries.length) : [] };
}

export function checkInvoiceRules(root, { on, jurisdiction } = {}) {
  const { report, rows: intents } = checkInvoiceIntents(root, { on });
  const base = { ...report, says: [], boundaries: [LIMIT] };
  const tax = openTaxPack(root, { jurisdiction, on });
  if (tax.unmeasured.length) return join(base, tax);
  if (!tax.data?.invoice) return join(base, { unmeasured: [`the tax pack ${tax.pack.id} lists nothing about the content of an invoice, so nothing was compared`] });
  const table = readRates(root, tax.pack.id, on);
  const found = ruleFindings(intents, tax.data, { jurisdiction: tax.pack.id.replace(/-tax$/, ''), rates: table.report.unmeasured.length ? [] : table.rates, tolerance: kernel.config(root).accounting?.tolerances?.invoiceTax });
  const format = tax.data.einvoicing?.schemas ? formatFindings(intents, tax.data.einvoicing) : {};
  const whole = join(join(join(base, table.report), found), { ...format, notes: [...(format.notes ?? []), ...table.mixed, ...usedPack(tax)] });
  return { ...whole, says: intents.length ? ['This says that no row lacks a detail or a mention this list asks for, and that no number is missing between the first and the last.'] : [] };
}

const STATUS_LIMIT = 'This reads the statuses you described. It does not open your program, and it does not say that any invoice was issued.';

export function checkInvoiceStatuses(root, { on, jurisdiction } = {}) {
  const { report, rows } = openBooks(root, { need: ['invoice-statuses'], on, money: false });
  const base = { ...report, boundaries: [STATUS_LIMIT] };
  const tax = openTaxPack(root, { jurisdiction, on });
  if (tax.unmeasured.length) return join(base, tax);
  const issuing = tax.data?.einvoicing?.issuing;
  if (!issuing) return join(base, { unmeasured: [`the tax pack ${tax.pack.id} does not say when an electronic invoice counts as issued, so nothing was compared`] });
  const whole = join(base, report.unmeasured.length ? {} : statusFindings(rows['invoice-statuses'], tax.data.einvoicing));
  return { ...join(whole, { notes: [...usedPack(tax)] }), says: ['This says that no status you described counts an invoice as issued before the receipt this pack names.'] };
}

const CHAIN_LIMIT = 'This reads the chain as you described it. It does not open a program, and it does not say that a figure is right or that a return may be sent.';

export function checkRecordsChain(root, { on = kernel.today(), jurisdiction } = {}) {
  const { report, rows } = openBooks(root, { need: ['records-chain'], on, money: false });
  const base = { ...report, boundaries: [CHAIN_LIMIT] };
  const tax = openTaxPack(root, { jurisdiction, on });
  if (tax.unmeasured.length) return join(base, tax);
  const rules = tax.data?.recordsChain;
  if (!rules) return join(base, { unmeasured: [`the tax pack ${tax.pack.id} has no rule about the way from the records to the return, so nothing was compared`] });
  const whole = join(base, report.unmeasured.length ? {} : chainFindings(rows['records-chain'], rules));
  return { ...join(whole, { notes: [...usedPack(tax), ...roadmapNotes(tax.data, on)] }), says: ['This says that every step you described is a digital link, except the ones named as by hand, and that the return goes out through an API.'] };
}

const NO_STATE = 'No state is covered: this plugin ships no threshold and no rate of any state. It did not compare your sales with a rule, and it does not say where a tax is due or not due.';

export function checkNexusFacts(root, { on, jurisdiction } = {}) {
  const { report, rows } = openBooks(root, { need: ['sales-tax-nexus'], on, money: false });
  const base = { ...report, boundaries: [NO_STATE] };
  const tax = openTaxPack(root, { jurisdiction, on });
  if (tax.unmeasured.length) return join(base, tax);
  if (tax.data?.taxSystem !== 'sales-and-use') return join(base, { unmeasured: [`the tax pack ${tax.pack.id} is not about sales and use tax, so nothing was read`] });
  const whole = join(base, report.unmeasured.length ? {} : nexusFindings(rows['sales-tax-nexus']));
  return { ...join(whole, { notes: [...usedPack(tax)] }), says: ['This says that each state you listed has a rule somebody read, a day to read it again, and a figure of yours.'] };
}
