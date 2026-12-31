// The command line of every check: <project folder or file> [--on YYYY-MM-DD] [--json] [flags].
// An argument that is not understood, or a crash, is "could not measure" (2), never 0 or 1.
import fs from 'node:fs';
import path from 'node:path';
import { createReport, print, unmeasured } from './report.mjs';

export const RULES = JSON.parse(fs.readFileSync(new URL('../data/rules.json', import.meta.url), 'utf8'));
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const isDay = (s) => DAY.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);

export function parseArgs(argv, flags = []) {
  const out = { target: undefined, on: new Date().toISOString().slice(0, 10), json: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') out.json = true;
    else if (arg === '--on') {
      out.on = argv[i += 1] ?? '';
      if (!isDay(out.on)) return { error: '--on takes a date written YYYY-MM-DD' };
    } else if (flags.includes(arg)) out[arg.slice(2)] = true;
    else if (arg.startsWith('-') || out.target !== undefined) return { error: `not understood: ${arg}` };
    else out.target = arg;
  }
  out.target = path.resolve(out.target ?? '.');
  return out;
}

/** The last row of a dated table that had started on `on`; null before the first. */
export const inForce = (levels, on) => [...levels].sort((a, b) => a.from.localeCompare(b.from)).filter((l) => l.from <= on).at(-1) ?? null;

/** 2 wins: run `check`, print its report, set the exit code. */
export function main({ title, notLookedAt, flags, check }) {
  const args = parseArgs(process.argv.slice(2), flags);
  let report = createReport();
  if (args.error) unmeasured(report, 'arguments', 'command line', args.error);
  else {
    if (args.on > RULES.expires) unmeasured(report, 'rules', 'data/rules.json', `the dated values expired on ${RULES.expires}: a store or platform may ask for more now, read the pages again`);
    try {
      check(report, args);
    } catch (err) {
      unmeasured(report, 'run', args.target, `the check stopped: ${err.code ?? err.message}`);
    }
  }
  process.exitCode = print(report, { title: args.error ? title : `${title} (${args.on})`, notLookedAt, json: args.json });
}
