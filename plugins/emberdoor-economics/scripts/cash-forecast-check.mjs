#!/usr/bin/env node
/**
 * cash-forecast-check: does the forecast add up, line by line, from the balance the bank shows?
 *
 *   node cash-forecast-check.mjs [<forecast.json>] [--root <dir>] [--json]
 *
 * Checks .emberdoor/economics/cash-forecast.json (or the file given): the weeks follow each other, each
 * opens where the one before closed, every total is the sum of its lines, every line has a driver, week 1
 * opens at the bank balance, and neither the plan nor the bank export changed since it was made.
 *
 * EXIT CODES: 0 it adds up · 1 it does not, or it is out of date · 2 could not measure (no forecast, no bank
 * export, or a difference from the bank and no limit chosen in finance.tolerances.bankBalance). 1 wins over 2.
 *
 * A week that closes below zero is a fact, not a mistake: exit 0, and a "signal" line that names it,
 * printed last. A clean check does not say the plan is complete, or that anyone is solvent.
 * Node >= 22, standard library only.
 */
import path from 'node:path';

import { specProblems } from '../lib/bank-export.mjs';
import { financeConfig, forecastFile, parseArgs, readJson, readOpening, sha256 } from '../lib/cash-files.mjs';
import { checkForecast, decimalsOf } from '../lib/cash-forecast.mjs';
import { isDay } from '../lib/money.mjs';
import { printJson, visibleLine } from '../lib/printable.mjs';

const BOUNDARY = 'This says the arithmetic holds. It does not say the plan is complete, or that anyone is solvent.';

function stale(root, doc, opening) {
  const out = [];
  if (doc.bankSha256 && opening.sha256 && doc.bankSha256 !== opening.sha256) out.push('the bank export changed after this forecast was made: make it again');
  if (doc.plan?.file) {
    const plan = readJson(path.resolve(root, String(doc.plan.file)), 'the plan');
    if (plan.text === undefined || sha256(plan.text) !== doc.plan.sha256) out.push(`the plan ${doc.plan.file} changed, or is gone, after this forecast was made: make it again`);
  }
  return out.map((message) => ({ week: null, message }));
}

function check(root, file) {
  const none = { findings: [], signals: [], figures: null };
  const got = readJson(path.resolve(root, file), 'the forecast');
  if (got.error) return { ...none, unmeasured: [got.error] };
  const doc = got.value;
  const cfg = financeConfig(root);
  if (cfg.error) return { ...none, unmeasured: [cfg.error] };
  const bad = specProblems(doc?.bank);
  const start = doc?.weeks?.[0]?.start;
  const opening = bad.length ? { error: `the forecast does not say how to read the bank export: ${bad.join('; ')}` }
    : isDay(start) ? readOpening(root, doc.bank, start, decimalsOf(doc), doc.currency) : { error: 'the first week has no start day' };
  const r = checkForecast(doc, opening, { tolerance: cfg.value.tolerances?.bankBalance });
  // Without the two stamps nobody can tell whether the inputs changed since.
  const unstamped = doc?.bankSha256 && doc.plan?.file && doc.plan.sha256 ? []
    : ['the forecast does not record the bank export and the plan it was made from: make it again'];
  return { ...r, unmeasured: [...r.unmeasured, ...unstamped], findings: [...r.findings, ...stale(root, doc ?? {}, opening)], notes: (opening.notes ?? []).map((n) => `note: ${n}`) };
}

function report(r) {
  for (const f of r.findings) console.log(visibleLine(`${f.week ? `${f.week}  ` : ''}${f.message}`));
  for (const u of r.unmeasured) console.log(visibleLine(`could not measure: ${u}`));
  if (r.code === 0) console.log(visibleLine(`${r.figures.weeks} weeks add up. Lowest: week ${r.figures.lowest.week}, ${r.figures.lowest.closing} ${r.figures.currency}. ${BOUNDARY}`));
  for (const n of r.notes ?? []) console.log(visibleLine(n));
  for (const s of r.signals) console.log(visibleLine(`signal negative-week: week ${s.week}, ending ${s.ends}, closes at ${s.closing}`));
}

const args = parseArgs(process.argv.slice(2), ['root'], ['json', 'help']);
if (args.help) console.log('usage: cash-forecast-check.mjs [<forecast.json>] [--root <dir>] [--json]');
else if (args.error || args.rest.length > 1) { console.error(visibleLine(`could not measure: ${args.error ?? 'one forecast at a time'}`)); process.exitCode = 2; }
else {
  const root = path.resolve(args.root ?? '.');
  const r = check(root, args.rest[0] ?? forecastFile(root));
  r.code = r.findings.length ? 1 : r.unmeasured.length ? 2 : 0;
  if (args.json) console.log(printJson({ ...r, boundary: BOUNDARY }));
  else report(r);
  process.exitCode = r.code;
}
