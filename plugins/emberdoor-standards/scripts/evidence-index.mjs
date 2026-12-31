#!/usr/bin/env node
// For each control: every record of a period, with its day. An auditor takes the sample from this list.
//
//   node evidence-index.mjs --period 2026-01-01..2026-12-31 [--control <id>] [--root <project>] [--plugins-dir <folder>] [--json]
//
// Merged pull requests and releases come from the exports in .emberdoor/exports; the list is as whole as the export.
// Exit 0 listed; 1 a merged pull request has no approval of another person; 2 something could not be read, no enabled
// plugin keeps a register that a flow needs, or there is no record at all: the list is not whole. 2 wins over 1. With
// --control only the flows of that control count.
import { profileNote } from '../lib/adopted.mjs';
import { isDay } from '../lib/catalogue.mjs';
import { readArgs, runCommand } from '../lib/check-command.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { evidenceIndex } from '../lib/evidence-index.mjs';
import { FLOWS, withFlows } from '../lib/flows.mjs';
import { openProject } from '../lib/kernel.mjs';
import { clean } from '../lib/printable.mjs';
import { readJson } from '../lib/standards-catalogue.mjs';

const BOUNDARY = 'this lists what is recorded. It does not know of work that left no record, and it does not say that a control works.';

const approved = (i) => (i.approvedOn ? `, approved on ${i.approvedOn}` : ', NOT APPROVED by another person');
const line = (i) => `   ${i.flow} ${i.on ?? 'no day'} ${i.ref}${'approvedOn' in i ? approved(i) : ''}`;

function read(argv) {
  const args = readArgs(argv, { values: ['--period', '--control', '--plugins-dir'] });
  const [from, on, more] = String(args.period ?? '').split('..');
  if (args.paths.length) args.problems.push(`${args.paths[0]} is not expected`);
  if (!isDay(from) || !isDay(on) || more !== undefined || from > on) args.problems.push('--period needs two days in order, as 2026-01-01..2026-12-31');
  if (args.problems.length) throw new Error(args.problems.join('; '));
  const { value, why } = readJson(FLOWS);
  if (why) throw new Error(why);
  if (args.control && !value.rows.some((r) => r.controls.includes(args.control))) throw new Error(`no flow serves the control ${args.control}`);
  return { args, from, on, rows: value.rows };
}

export async function run(argv) {
  const { args, from, on, rows } = read(argv);
  const project = withFlows(await openProject({ root: args.root, on, from, pluginsDir: args['plugins-dir'] }));
  if (project.why) throw new Error(project.why);
  const controls = evidenceIndex(project, rows, args.control);
  const unmeasured = [...new Set(controls.flatMap((c) => c.unmeasured))];
  const items = controls.flatMap((c) => c.items);
  const code = unmeasured.length || !items.length ? 2 : items.some((i) => i.approvedOn === null) ? 1 : 0;
  const profile = profileNote(project.root);
  if (args.json) {
    console.log(JSON.stringify({ ...(profile ? { profile } : {}), code, from, on, controls, unmeasured, boundary: BOUNDARY }, null, 2));
    return code;
  }
  const text = [
    ...(profile ? [profile] : []), `Period: ${from} to ${on}`,
    ...controls.flatMap((c) => [`${c.control}: ${c.items.length} record(s) (${c.flows.join(', ')})`, ...c.items.map(line)]),
    ...unmeasured.map((u) => `could not measure: ${u}`), ...(items.length ? [] : ['no record at all in this period']), `Boundary: ${BOUNDARY}`,
  ];
  console.log(text.map((l) => (l.startsWith('   ') ? `   ${clean(l.slice(3))}` : clean(l))).join('\n'));
  return code;
}

if (startedDirectly(import.meta.url)) runCommand(run);
