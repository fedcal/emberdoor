#!/usr/bin/env node
// What share of the people who answered would pay each price? From raw answers only.
//
//   node wtp.mjs --responses <answers.csv> --plan <wtp.json>
//
// wtp.json: { "method": "highest-price", "respondentColumn": "...", "priceColumn": "...",
// "currency": "EUR", "minResponses": 30 }. "highest-price": each person states the most they would pay.
import { amount, csv, isText, json, program } from '../lib/inputs.mjs';

const BOUNDARY = 'Boundary: this counts what people said they would pay, not what they paid, and only the people who answered.';
const METHODS = ['highest-price'];

program(import.meta.url, ['responses', 'plan'], BOUNDARY, (args, out) => {
  const plan = json(args, out, 'plan');
  if (!plan) return;
  if (!METHODS.includes(plan.method) || !isText(plan.respondentColumn) || !isText(plan.priceColumn) || !isText(plan.currency) || !(plan.minResponses >= 1)) {
    out.unmeasured.push(`the plan needs "method" (${METHODS.join(', ')}), "respondentColumn", "priceColumn", "currency" and "minResponses"`); return;
  }
  // A table of percentages has no column of people: it is refused here.
  const rows = csv(args, out, 'responses', [plan.respondentColumn, plan.priceColumn]);
  if (!rows) return;
  const prices = [];
  // A person is named by row: the column may hold an address.
  const seen = new Map();
  for (const [i, r] of rows.entries()) {
    const [who, price] = [r[plan.respondentColumn], amount(r[plan.priceColumn])];
    if (!who || price === null || price < 0) out.findings.push(`row ${i + 2}: no person or no amount`);
    else if (seen.has(who)) out.findings.push(`row ${i + 2}: the person of row ${seen.get(who)} answered twice`);
    else { seen.set(who, i + 2); prices.push(price); }
  }
  if (out.findings.length) return;
  if (prices.length < plan.minResponses) { out.unmeasured.push(`${prices.length} answer(s), ${plan.minResponses} are needed`); return; }
  out.lines.push(`n = ${prices.length}, method ${plan.method}`);
  for (const p of [...new Set(prices)].sort((a, b) => a - b)) {
    const share = prices.filter((x) => x >= p).length / prices.length;
    out.lines.push(`${p} ${plan.currency}: ${(share * 100).toFixed(1)}% would pay, revenue per person asked ${(p * share).toFixed(2)}`);
  }
  out.checked = prices.length;
});
