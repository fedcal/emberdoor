#!/usr/bin/env node
// Is each discount inside the authority of who gave it, or approved by somebody else who has it?
//
//   node deal-check.mjs --deals <deals.csv> --policy <discount-policy.json>
//
// deals: deal, listPrice, price, preparer, approver. policy: { "preparerUpToPercent": 10,
// "bands": [ { "upToPercent": 25, "approvers": ["Name"] } ] }. It approves nothing.
import { amount, csv, isNumber, json, program } from '../lib/inputs.mjs';

const BOUNDARY = 'Boundary: this checks recorded names against your policy. It approves nothing and reads no contract clause: clauses go to emberdoor-legal.';
const name = (s) => s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');

program(import.meta.url, ['deals', 'policy'], BOUNDARY, (args, out) => {
  const policy = json(args, out, 'policy');
  const deals = csv(args, out, 'deals', ['deal', 'listPrice', 'price', 'preparer', 'approver']);
  if (!policy || !deals) return;
  if (!isNumber(policy.preparerUpToPercent) || !Array.isArray(policy.bands) || !policy.bands.every((b) => isNumber(b?.upToPercent) && Array.isArray(b.approvers))) {
    out.unmeasured.push('the policy needs "preparerUpToPercent" and "bands" of { upToPercent, approvers }'); return;
  }
  for (const d of deals) {
    const [list, price] = [amount(d.listPrice), amount(d.price)];
    if (!(list > 0) || !(price >= 0)) { out.unmeasured.push(`${d.deal}: listPrice and price must be amounts`); continue; }
    const discount = +(((list - price) / list) * 100).toFixed(6);
    if (discount <= policy.preparerUpToPercent) continue;
    // Anybody of a band that reaches the discount may approve it.
    const allowed = policy.bands.filter((b) => b.upToPercent >= discount).flatMap((b) => b.approvers.map(name));
    const say = (text) => out.findings.push(`${d.deal}: ${discount}% discount ${text}`);
    if (!name(d.preparer)) say('has no preparer recorded: whether the approver is another person cannot be told');
    else if (!allowed.length) say('is above every band of the policy');
    else if (!d.approver) say('has no recorded approver');
    else if (name(d.approver) === name(d.preparer)) say('is approved by the person who prepared it');
    else if (!allowed.includes(name(d.approver))) say(`is approved by ${d.approver}, whose band does not reach it`);
  }
  out.checked = deals.length;
});
