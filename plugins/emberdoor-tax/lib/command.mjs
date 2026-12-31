/**
 * What the workpaper scripts of this plugin share. EXIT CODES: 0 nothing to correct, 1 findings, 2 could not measure;
 * 2 wins over 1, and both are printed. Node standard library only.
 *
 *   run({ usage, names, words, papers, boundary, work })   work({ root, args, on }) returns a report
 *   readRegisters(root, need, may, on)                     { report, rows }, read and checked by the kernel
 */
import path from 'node:path';

import { kernel, kernelProblem } from './kernel-live.mjs';

const PAPER = { flag: 'workpaper', options: ['engagement', 'by', 'users'] };
const HOME = { department: 'emberdoor-tax', folder: 'tax/papers' };
const LONGEST = 1_000;
const empty = () => ({ findings: [], unmeasured: [], notes: [], notices: [] });

function parse(argv, names, flags) {
  const out = { rest: [], error: null };
  for (let i = 0; i < argv.length; i += 1) {
    const name = argv[i].replace(/^--/, '');
    if (!argv[i].startsWith('--')) out.rest.push(argv[i]);
    else if (flags.includes(name)) out[name] = true;
    else if (names.includes(name) && argv[i + 1] !== undefined && !argv[i + 1].startsWith('--')) { out[name] = argv[i + 1]; i += 1; }
    else return { ...out, error: names.includes(name) ? `${argv[i]} needs a value` : `unknown option ${argv[i]}` };
  }
  return out;
}

function print(report, boundary, json) {
  const code = report.unmeasured.length ? 2 : report.findings.length ? 1 : 0;
  if (json) console.log(kernel ? kernel.printJson({ code, ...report, boundary }) : JSON.stringify({ code, ...report, boundary }, null, 2));
  else {
    const line = (s) => console.log(kernel ? kernel.cut(kernel.clean(String(s)), LONGEST) : String(s));
    for (const f of report.findings) line(`${f.at}  ${f.rule}: ${f.message}${f.why ? `. ${f.why}` : ''}`);
    for (const u of report.unmeasured) line(`could not measure: ${u}`);
    for (const n of [...report.notes, ['nothing to correct', 'something to correct', 'COULD NOT MEASURE, this is not a pass'][code], boundary, ...report.notices.map((x) => `Notice: ${x}`)]) line(n);
  }
  return code;
}

export function run({ usage, names = [], words = [0, 0], papers = false, boundary, work }) {
  const args = parse(process.argv.slice(2), ['root', 'on', ...names, ...(papers ? PAPER.options : [])], ['json', 'help', ...(papers ? [PAPER.flag] : [])]);
  if (args.help) { console.log(`usage: ${usage}`); return; }
  const wrong = kernelProblem ?? args.error ?? (args.rest.length < words[0] || args.rest.length > words[1] ? `usage: ${usage}` : null)
    ?? (args.on !== undefined && !kernel.isDate(args.on) ? '--on must be a real day as YYYY-MM-DD' : null);
  const answer = () => {
    if (wrong) return { unmeasured: [wrong] };
    // A script that breaks has measured nothing: 2, never the 1 that Node gives.
    try {
      const at = { root: path.resolve(args.root ?? '.'), args, on: args.on ?? kernel.today() };
      const report = { ...empty(), ...work(at) };
      return papers ? kernel.withPaper(report, at, HOME) : report;
    } catch (e) { return { unmeasured: [`the check stopped: ${e.message}`] }; }
  };
  process.exitCode = print({ ...empty(), ...answer() }, boundary, args.json || process.argv.includes('--json'));
}

export function readRegisters(root, need, may, on) {
  const loaded = kernel.loadDescriptions({ root, pluginsDir: kernel.defaultPluginsDir(), enabled: null });
  const report = empty();
  const rows = {};
  for (const id of [...need, ...may]) {
    rows[id] = [];
    const place = kernel.rowsFile(root, id);
    if (may.includes(id) && place.missing) continue;
    const r = kernel.checkRegister(id, { root, on, loaded });
    const got = place.file && r.d ? kernel.readRows(place.file, r.d) : {};
    rows[id] = got.rows ?? [];
    report.unmeasured.push(...[...r.unmeasured, ...(got.rows || r.unmeasured.length ? [] : ['it could not be read'])].map((u) => `${id}: ${u}`));
    report.findings.push(...r.findings.map((f) => ({ at: `${id}  ${f.id ?? '(whole register)'}  ${f.field ?? ''}`.trimEnd(), rule: f.rule, message: f.message, why: f.why })));
    report.notices = [...new Set([...report.notices, ...(r.d ? kernel.noticesFor(r.d.regulated) : [])])];
  }
  return { report, rows };
}
