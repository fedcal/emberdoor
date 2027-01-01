#!/usr/bin/env node
// Five checks on a sales pipeline export. Reads it, changes nothing, contacts nobody.
//
//   node check-pipeline.mjs --export <deals.csv> [--on YYYY-MM-DD] [--root <project>] [--json]
//
// Columns: deal, stage, owner, closeDate, amount, currency, contract, stageSince.
// Config sales.pipeline: { "stages": [], "open": [], "won": "won", "maxDaysInStage": { "<stage>": 30 } }.
import { csv, isDay, isNumber, amount, isText, program } from '../lib/inputs.mjs';

const BOUNDARY = 'Boundary: this checks what the export says. It does not say a deal is real, a contract is signed or an amount is right.';
const COLUMNS = ['deal', 'stage', 'owner', 'closeDate', 'amount', 'currency', 'contract', 'stageSince'];

program(import.meta.url, ['export', 'on'], BOUNDARY, (args, out, config) => {
  const rows = csv(args, out, 'export', COLUMNS);
  const p = config.pipeline ?? {};
  const list = (v) => Array.isArray(v) && v.length > 0 && v.every(isText);
  if (!list(p.stages) || !list(p.open) || !isText(p.won)) out.unmeasured.push('set sales.pipeline.stages, .open and .won in config.json: no stage is assumed');
  else {
    const strays = [...p.open, p.won, ...Object.keys(p.maxDaysInStage ?? {})].filter((s) => !p.stages.includes(s));
    if (strays.length) out.unmeasured.push(`sales.pipeline names ${[...new Set(strays)].map((s) => `"${s}"`).join(', ')}, which is not in .stages`);
  }
  const on = args.on ?? new Date().toISOString().slice(0, 10);
  if (!isDay(on)) out.unmeasured.push(`--on must be a day of the calendar, YYYY-MM-DD, got ${on}`);
  if (!rows || out.unmeasured.length) return;
  const ages = [];
  for (const d of rows) {
    const say = (rule, text) => out.findings.push(`${d.deal}: [${rule}] ${text}`);
    const open = p.open.includes(d.stage);
    if (!p.stages.includes(d.stage)) say('stage', `"${d.stage}" is not an allowed stage`);
    if (open && !d.owner) say('owner', 'an open deal has no owner');
    if (open && !isDay(d.closeDate)) say('close-date', 'an open deal has no close date');
    else if (open && d.closeDate < on) say('close-date', `the close date ${d.closeDate} is past`);
    if (amount(d.amount) === null || !/^[A-Z]{3}$/.test(d.currency)) say('amount', `"${d.amount}" ${d.currency || '(no currency)'} is not an amount with a three-letter currency`);
    if (d.stage === p.won && !d.contract) say('contract', 'a won deal has no contract reference');
    if (!open) continue;
    const max = p.maxDaysInStage?.[d.stage];
    if (!isDay(d.stageSince) || d.stageSince > on) out.unmeasured.push(`${d.deal}: [stage-age] "stageSince" is not a day up to ${on}`);
    else if (!isNumber(max)) out.unmeasured.push(`${d.deal}: [stage-age] set sales.pipeline.maxDaysInStage for "${d.stage}"`);
    else {
      const days = (Date.parse(on) - Date.parse(d.stageSince)) / 86_400_000;
      ages.push(`${d.stage}: ${d.deal} ${days} day(s)`);
      if (days > max) say('stage-age', `${days} days in "${d.stage}", the limit is ${max}`);
    }
  }
  out.lines.push('stage ageing', ...ages.sort());
  out.checked = rows.length;
});
