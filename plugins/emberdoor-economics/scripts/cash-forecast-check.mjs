#!/usr/bin/env node
/**
 * cash-forecast-check: does the forecast add up, line by line, from the balance the bank shows?
 *
 *   node cash-forecast-check.mjs [<forecast.json>] [--root <dir>] [--json]
 *     --workpaper [--by <agent or person>] [--engagement <id>] [--users self,professional-adviser]
 *     --signals          prints the signal.v1 list for the departments that must know of a week below zero
 *     --wave <wave>      a finding when that list is not on the blackboard of the wave
 *
 * Checks .emberdoor/economics/cash-forecast.json (or the file given): the weeks follow each other, each
 * opens where the one before closed, every total is the sum of its lines, every line has a driver, week 1
 * opens at the bank balance, and neither the plan nor the bank export changed since it was made.
 *
 * EXIT CODES: 0 it adds up · 1 it does not, or it is out of date · 2 could not measure (no forecast, no bank
 * export, or a difference from the bank and no limit chosen in finance.tolerances.bankBalance). 2 wins over 1.
 *
 * With --workpaper a forecast that answers 0 is kept as a workpaper.v1 with its table. It is the only thing written.
 *
 * A week that closes below zero is a fact, not a mistake: exit 0, and a "signal" line that names it,
 * printed last. A clean check does not say the plan is complete, or that anyone is solvent.
 * Node >= 22, standard library only.
 */
import path from 'node:path';

import { specProblems } from '../lib/bank-export.mjs';
import { financeConfig, forecastFile, parseArgs, readJson, readOpening, sha256 } from '../lib/cash-files.mjs';
import { checkForecast, decimalsOf } from '../lib/cash-forecast.mjs';
import { cashPaper, cashSignals, signalGaps } from '../lib/cash-paper.mjs';
import { kernelProblem } from '../lib/kernel-live.mjs';
import { isDay } from '../lib/money.mjs';
import { PAPER_FLAG, PAPER_OPTIONS, withPaper } from '../lib/paper.mjs';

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
  return { ...r, unmeasured: [...r.unmeasured, ...unstamped], findings: [...r.findings, ...stale(root, doc ?? {}, opening)], notes: opening.assumed ? [`note: ${opening.assumed}`] : [], paper: () => cashPaper(doc, { ...r, assumed: opening.assumed }, file) };
}

/** The wave of the signals, then the workpaper: work that nobody was told about is not finished. */
function handOn(r, { root, args, file }) {
  if (args.wave === undefined) return withPaper(r, { root, args });
  if (kernelProblem) return { ...r, unmeasured: [...r.unmeasured, kernelProblem] };
  const gaps = signalGaps(root, args.wave, cashSignals(r, file));
  return withPaper({ ...r, findings: [...r.findings, ...gaps.findings], unmeasured: [...r.unmeasured, ...gaps.unmeasured] }, { root, args });
}

function report(r) {
  for (const f of r.findings) console.log(`${f.week ?? f.at ?? ''}  ${f.message}`.trimStart());
  for (const u of r.unmeasured) console.log(`could not measure: ${u}`);
  if (r.code === 0) console.log(`${r.figures.weeks} weeks add up. Lowest: week ${r.figures.lowest.week}, ${r.figures.lowest.closing} ${r.figures.currency}. ${BOUNDARY}`);
  for (const n of r.notes ?? []) console.log(n);
  for (const s of r.signals) console.log(`signal negative-week: week ${s.week}, ending ${s.ends}, closes at ${s.closing}`);
}

const args = parseArgs(process.argv.slice(2), ['root', 'wave', ...PAPER_OPTIONS], ['json', 'help', 'signals', PAPER_FLAG]);
if (args.help) console.log('usage: cash-forecast-check.mjs [<forecast.json>] [--root <dir>] [--json] [--workpaper] [--signals] [--wave <wave>]');
else if (args.error || args.rest.length > 1) { console.error(`could not measure: ${args.error ?? 'one forecast at a time'}`); process.exitCode = 2; }
else {
  const root = path.resolve(args.root ?? '.');
  const file = args.rest[0] ?? forecastFile(root);
  const { paper, ...r } = handOn(check(root, file), { root, args, file });
  r.code = r.unmeasured.length ? 2 : r.findings.length ? 1 : 0;
  if (args.signals && r.code === 0) console.log(JSON.stringify(cashSignals(r, file), null, 2));
  else if (args.json) console.log(JSON.stringify({ ...r, boundary: BOUNDARY }, null, 2));
  else report(r);
  process.exitCode = r.code;
}
