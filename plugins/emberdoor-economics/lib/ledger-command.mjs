/**
 * What the ledger scripts share: arguments, the printed answer and the exit code. Node standard library only.
 * EXIT CODES: 0 nothing to correct · 1 findings · 2 could not measure. 2 wins over 1.
 */

import path from 'node:path';

import { parseArgs } from './cash-files.mjs';
import { kernel, kernelProblem } from './kernel-live.mjs';
import { PAPER_FLAG, PAPER_OPTIONS, withPaper } from './paper.mjs';

const MAX_SHOWN = 1_000;
const EMPTY = { findings: [], unmeasured: [], notes: [], notices: [], boundaries: [] };
const VERDICT = ['nothing to correct in what was compared', 'findings to look at', 'COULD NOT MEASURE, this is not a pass'];

function print(report, json) {
  const code = report.unmeasured.length ? 2 : report.findings.length ? 1 : 0;
  const line = (s) => (kernel ? kernel.cut(kernel.clean(String(s)), MAX_SHOWN) : String(s));
  if (json) { console.log(kernel ? kernel.printJson({ code, ...report }) : JSON.stringify({ code, ...report }, null, 2)); return code; }
  for (const f of report.findings) console.log(line(`${f.at}  ${f.rule}: ${f.message}${f.why ? `. ${f.why}` : ''}`));
  for (const u of report.unmeasured) console.log(line(`could not measure: ${u}`));
  for (const n of report.notes) console.log(line(n));
  console.log(VERDICT[code]);
  for (const b of [...report.boundaries, ...report.notices.map((n) => `Notice: ${n}`)]) console.log(line(b));
  return code;
}

/**
 * `work({ root, args, on })` returns a part of a report; `boundary` is printed with every answer. A report with `paper`, a
 * function that gives the specification of a workpaper, can be kept as one with --workpaper, when its code is 0.
 */
export function run({ usage, names = [], papers = false, boundary, work }) {
  const args = parseArgs(process.argv.slice(2), ['root', 'on', ...names, ...(papers ? PAPER_OPTIONS : [])], ['json', 'help', ...(papers ? [PAPER_FLAG] : [])]);
  if (args.help) { console.log(`usage: ${usage}`); return; }
  const wrong = kernelProblem ?? args.error ?? (args.rest.length ? `usage: ${usage}` : null) ?? (args.on !== undefined && !kernel.isDate(args.on) ? '--on must be a real day as YYYY-MM-DD' : null);
  const answer = () => {
    if (wrong) return { unmeasured: [wrong] };
    // A script that breaks has measured nothing: 2, never the 1 that Node gives.
    try {
      const at = { root: path.resolve(args.root ?? '.'), args, on: args.on ?? kernel.today() };
      return withPaper({ ...EMPTY, ...work(at) }, at);
    } catch (e) { return { unmeasured: [`the check stopped: ${e.message}`] }; }
  };
  process.exitCode = print({ ...EMPTY, ...answer(), boundaries: [boundary] }, args.json || process.argv.includes('--json'));
}

/** The registers' own findings with those of a comparison, which is made only when everything could be read. */
export function compare(books, make) {
  const { findings, unmeasured, notices } = books;
  const found = unmeasured.length ? {} : make();
  return { findings: [...findings, ...(found.findings ?? [])], unmeasured: [...unmeasured, ...(found.unmeasured ?? [])], notes: found.notes ?? [], notices, ...(found.paper ? { paper: found.paper } : {}) };
}
