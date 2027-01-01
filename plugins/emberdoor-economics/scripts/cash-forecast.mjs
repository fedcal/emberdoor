#!/usr/bin/env node
/**
 * cash-forecast: the weeks ahead, computed from a plan and the balance your bank shows.
 *
 *   node cash-forecast.mjs [--root <dir>] [--plan <file>] [--weeks <n>] [--out <file.json>]
 *
 * Reads .emberdoor/economics/cash-plan.json: the start day, how to read the bank export, and one line
 * per expected receipt or payment, each with its driver. Writes the forecast as JSON, and the same
 * forecast as a table to read next to it (.md). The number of weeks is yours to choose: --weeks, or
 * finance.treasury.horizonWeeks in .emberdoor/config.json. There is no default.
 *
 * EXIT CODES: 0 written · 1 the plan has problems, nothing written · 2 could not measure (no plan, no
 * bank export, a balance that cannot be read with certainty, no number of weeks), nothing written.
 *
 * It computes what the plan says. It never adds a line, a rate or a tax the plan does not hold.
 * Node >= 22, standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';

import { financeConfig, forecastFile, parseArgs, planFile, readJson, readOpening, sha256 } from '../lib/cash-files.mjs';
import { buildForecast, checkForecast, decimalsOf, planProblems } from '../lib/cash-forecast.mjs';
import { visibleLine } from '../lib/printable.mjs';

const MAX_WEEKS = 520; // not a business value: the longest forecast this script writes
const args = parseArgs(process.argv.slice(2), ['root', 'plan', 'weeks', 'out'], ['help']);

const cell = (s) => String(s).replace(/[\\|]/g, '\\$&').replace(/\s+/g, ' ');
function asTable(f, figures, notes) {
  const c = f.currency;
  const { lowest, margin } = figures;
  const drop = margin && (margin.permille === 0
    ? `Cash is already used up in ${margin.week}, before any receipt is missing.`
    : `If all receipts came in ${margin.permille / 10}% lower, cash would be used up in ${margin.week}.`);
  return [
    `# Cash forecast, ${f.weeks[0].start} to ${f.weeks.at(-1).end}`, '',
    `Opening balance: ${f.weeks[0].opening} ${c}, the last balance of the bank export (${f.openingDate}).`, '',
    `Lowest week: week ${lowest.week}, ending ${lowest.ends}, closes at ${lowest.closing} ${c}.`, ...(drop ? ['', drop] : []), '',
    `| Week | From | To | Opening | Receipts | Payments | Closing |`, '|---:|---|---|---:|---:|---:|---:|',
    ...f.weeks.map((w) => `| ${w.week} | ${w.start} | ${w.end} | ${w.opening} | ${w.receipts} | ${w.payments} | ${w.closing} |`), '',
    '## Every line, and why it moves', '', '| Week | Day | Line | Amount | Driver |', '|---:|---|---|---:|---|',
    ...f.weeks.flatMap((w) => w.items.map((i) => `| ${w.week} | ${i.date} | ${cell(i.name)} | ${i.amount} | ${cell(i.driver)} |`)), '',
    ...(notes.length ? ['## To know', '', ...notes.map((n) => `- ${n}`), ''] : []),
  ].join('\n');
}

function weeksWanted(root) {
  if (args.weeks !== undefined) return { value: Number(args.weeks) };
  const cfg = financeConfig(root);
  return cfg.error ? cfg : { value: cfg.value.treasury?.horizonWeeks };
}

function main() {
  if (args.help) { console.log('usage: cash-forecast.mjs [--root <dir>] [--plan <file>] [--weeks <n>] [--out <file.json>]'); return 0; }
  const stop = (message) => { console.error(visibleLine(`could not measure: ${message}`)); return 2; };
  if (args.error || args.rest.length) return stop(args.error ?? `unexpected ${args.rest[0]}`);
  const root = path.resolve(args.root ?? '.');
  const got = readJson(path.resolve(root, args.plan ?? planFile(root)), 'the plan');
  if (got.error) return stop(got.error);
  const problems = planProblems(got.value);
  if (problems.length) { console.log([...problems, `${problems.length} to fix in the plan. Nothing was written.`].map((l) => visibleLine(l)).join('\n')); return 1; }
  const weeks = weeksWanted(root);
  if (weeks.error) return stop(weeks.error);
  if (!Number.isInteger(weeks.value) || weeks.value < 1 || weeks.value > MAX_WEEKS) return stop(`how many weeks ahead do you want to see, from 1 to ${MAX_WEEKS}? (--weeks, or finance.treasury.horizonWeeks in .emberdoor/config.json)`);
  const opening = readOpening(root, got.value.bank, got.value.start, decimalsOf(got.value), got.value.currency);
  if (opening.error) return stop(opening.error);

  const { forecast, notes } = buildForecast(got.value, opening, weeks.value);
  const plan = { file: (args.plan ?? planFile(root)).split(path.sep).join('/'), sha256: sha256(got.text) };
  const doc = { ...forecast, plan, bankSha256: opening.sha256 };
  const { figures } = checkForecast(doc, opening);
  const out = path.resolve(root, args.out ?? forecastFile(root));
  const table = `${out.replace(/\.json$/i, '')}.md`;
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, `${JSON.stringify(doc, null, 2)}\n`);
  fs.writeFileSync(table, asTable(doc, figures, notes));
  console.log(visibleLine(`opening ${doc.weeks[0].opening} ${doc.currency} on ${opening.date}; lowest week ${figures.lowest.week}, ${figures.lowest.closing} ${doc.currency}`));
  for (const n of notes) console.log(visibleLine(`note: ${n}`));
  console.log(visibleLine(`written: ${path.relative(root, out)} and ${path.relative(root, table)}`));
  return 0;
}

process.exitCode = main();
