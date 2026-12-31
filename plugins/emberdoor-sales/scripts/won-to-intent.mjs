#!/usr/bin/env node
// A won deal and its quote become rows of the accounting register "invoice-intents". Prints them;
// writes nothing, issues nothing.
//
//   node won-to-intent.mjs --export <deals.csv> --quote <quote.json> [--root <project>] [--json]
//
// quote.json: { deal, issuer, customer, number, plannedOn, description, currency, decimals, net, tax,
// taxRate?, taxRateSource?, taxNote? }. Amounts are text. No tax is computed: the quote states it.
import { amount, csv, isText, json, program } from '../lib/inputs.mjs';

const BOUNDARY = 'Boundary: an intent is not an invoice. No tax is computed and none of the accounting system is written to.';
const NEEDED = ['deal', 'issuer', 'customer', 'number', 'plannedOn', 'description', 'currency', 'net', 'tax'];
const OPTIONAL = ['taxRate', 'taxRateSource', 'taxNote', 'series', 'suppliedOn'];

program(import.meta.url, ['export', 'quote'], BOUNDARY, (args, out, config) => {
  const rows = csv(args, out, 'export', ['deal', 'stage', 'amount', 'currency', 'contract']);
  const q = json(args, out, 'quote');
  if (!rows || !q) return;
  const absent = NEEDED.filter((k) => !isText(q[k]));
  if (!Number.isInteger(q.decimals) || q.decimals < 0 || q.decimals > 3) absent.push('decimals');
  if (absent.length) { out.unmeasured.push(`the quote lacks ${absent.join(', ')}`); return; }
  if (amount(q.net, q) === null || amount(q.tax, q) === null) { out.unmeasured.push('"net" and "tax" must be amounts written as text, such as "1000.00"'); return; }
  const deal = rows.find((d) => d.deal === q.deal);
  if (!deal) { out.unmeasured.push(`the export has no deal ${q.deal}`); return; }
  out.checked = 1;
  if (deal.stage !== (config.pipeline?.won ?? 'won')) out.findings.push(`${q.deal}: the deal is at "${deal.stage}", not won`);
  if (!deal.contract) out.findings.push(`${q.deal}: a won deal has no contract reference`);
  if (deal.currency !== q.currency || amount(deal.amount, q) !== amount(q.net, q)) out.findings.push(`${q.deal}: the quote says ${q.net} ${q.currency}, the deal says ${deal.amount} ${deal.currency}`);
  if (out.findings.length) return;
  const scale = 10 ** q.decimals;
  const total = ((Math.round(amount(q.net, q) * scale) + Math.round(amount(q.tax, q) * scale)) / scale).toFixed(q.decimals);
  const row = {
    id: `deal-${q.deal}`.toLowerCase().replace(/[^a-z0-9-]+/g, '-'),
    ...Object.fromEntries([...NEEDED.slice(1), ...OPTIONAL].filter((k) => q[k] !== undefined).map((k) => [k, q[k]])),
    basis: deal.contract, decimals: q.decimals, total, state: 'draft',
  };
  out.intents = [row];
  out.lines.push(JSON.stringify({ register: 'invoice-intents', rows: [row] }, null, 2));
});
