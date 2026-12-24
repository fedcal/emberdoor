/**
 * What the scripts of this plugin share: arguments, the printed answer and the exit code.
 * EXIT CODES: 0 every rule holds · 1 findings · 2 could not measure. 2 wins over 1, and the findings are
 * still printed. Node standard library only.
 */

import path from 'node:path';

import { codeOf, newReport } from './books.mjs';
import { kernel, kernelProblem } from './kernel.mjs';

/** --name value and bare words; `error` names what is not understood. */
export function parseArgs(argv, names) {
  const out = { rest: [], error: null };
  for (let i = 0; i < argv.length; i += 1) {
    const name = argv[i].replace(/^--/, '');
    if (!argv[i].startsWith('--')) out.rest.push(argv[i]);
    else if (name === 'json' || name === 'help') out[name] = true;
    else if (!names.includes(name)) return { ...out, error: `unknown option ${argv[i]}` };
    else if (argv[i + 1] === undefined || argv[i + 1].startsWith('--')) return { ...out, error: `${argv[i]} needs a value` };
    else { out[name] = argv[i + 1]; i += 1; }
  }
  return out;
}

export function print(report, json) {
  const code = codeOf(report);
  if (json) { console.log(JSON.stringify({ code, ...report }, null, 2)); return code; }
  for (const f of report.findings) console.log(`${f.at}  ${f.rule}: ${f.message}${f.why ? `. ${f.why}` : ''}`);
  for (const u of report.unmeasured) console.log(`could not measure: ${u}`);
  for (const n of report.notes) console.log(n);
  console.log(['every rule holds', `${report.findings.length} finding${report.findings.length === 1 ? '' : 's'} to look at`, 'COULD NOT MEASURE, this is not a pass'][code]);
  for (const b of report.boundaries) console.log(b);
  for (const n of report.notices) console.log(`Notice: ${n}`);
  return code;
}

/** A script that breaks has measured nothing: 2, never the 1 that Node gives and that means findings here. */
export function attempt(work, input) {
  try { return work(input); } catch (e) { return { ...newReport(), unmeasured: [`the check stopped: ${e.message}`] }; }
}

/**
 * Run one script. `spec`: usage, names (its options), words [least, most] of bare words, and
 * work({ root, args }) which returns a report.
 */
export function run({ usage, names = [], words = [0, 0], work }) {
  const args = parseArgs(process.argv.slice(2), ['root', ...names]);
  if (args.help) { console.log(`usage: ${usage}`); return; }
  const wrong = args.error ?? (args.rest.length < words[0] || args.rest.length > words[1] ? `usage: ${usage}` : null)
    ?? kernelProblem
    ?? (args.on !== undefined && !kernel.isDate(args.on) ? '--on must be a real day as YYYY-MM-DD' : null);
  const report = wrong ? { ...newReport(), unmeasured: [wrong] } : attempt(work, { root: path.resolve(args.root ?? '.'), args });
  process.exitCode = print(report, process.argv.includes('--json')); // also when the arguments are wrong
}
