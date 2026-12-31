#!/usr/bin/env node
// What did the work of the project leave behind, flow by flow, for the controls of the adopted standards?
//
//   node flow-map-check.mjs --all | [--domain infra] [--flow F18] [--root <project>] [--on YYYY-MM-DD] [--from YYYY-MM-DD] [--write <wave>] [--json]
//
// Domains: sdlc, product, infra, finance, customers, people, leadership. --all, or neither --domain nor --flow, reports every flow and the
// nine shared records of ims-check.mjs. --flows <file> and --catalogue <file> read another table; --plugins-dir <folder> reads the
// registers of every plugin of a folder.
// Exit 0 no gap; 1 a record is missing or incomplete, or a row names a control that no pack holds; 2 something could not
// be read, or nothing was measured. 2 wins over 1. A question for a person (undetermined) is always printed, and beside
// something that was measured it ends with 0.
import { isDay } from '../lib/catalogue.mjs';
import { readArgs, runCommand } from '../lib/check-command.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { state } from '../lib/flow-state.mjs';
import { FLOWS, flowState, withFlows, wrongFlows } from '../lib/flows.mjs';
import { ELEMENTS } from '../lib/ims-elements.mjs';
import { openProject } from '../lib/kernel.mjs';
import { CATALOGUE, readJson } from '../lib/standards-catalogue.mjs';
import { print, write } from '../lib/state-report.mjs';

const BOUNDARY = 'this reads whether each flow left its record, complete and in date. It does not judge the work, and it does not say that a standard is met: that is for an auditor.';
const read = (file) => { const { value, why } = readJson(file); if (why) throw new Error(why); if (!Array.isArray(value?.rows)) throw new Error(`${file} holds no "rows"`); return value.rows; };

function chosen(rows, args) {
  const picked = rows.filter((r) => (!args.domain || r.domain === args.domain) && (!args.flow || r.id === args.flow));
  if (!picked.length) throw new Error(`no flow matches. Domains: ${[...new Set(rows.map((r) => r.domain))].join(', ')}`);
  return picked;
}

export async function run(argv) {
  const args = readArgs(argv, { flags: ['--all'], values: ['--domain', '--flow', '--on', '--from', '--write', '--flows', '--catalogue', '--plugins-dir'] });
  if (args.paths.length) args.problems.push(`${args.paths[0]} is not expected`);
  for (const k of ['on', 'from']) if (args[k] !== undefined && !isDay(args[k])) args.problems.push(`--${k} needs a day as YYYY-MM-DD, not "${args[k]}"`);
  if (args.all && (args.domain || args.flow)) args.problems.push('--all goes without --domain and --flow');
  if (args.problems.length) throw new Error(args.problems.join('; '));
  const rows = read(args.flows ?? FLOWS);
  const project = withFlows(await openProject({ root: args.root, on: args.on, from: args.from, pluginsDir: args['plugins-dir'] }), { catalogue: args.catalogue });
  if (project.why) throw new Error(project.why);
  const wrong = wrongFlows(rows, project.controls, new Set(read(args.catalogue ?? CATALOGUE).map((r) => r.id)));
  const elements = args.domain || args.flow ? [] : Object.entries(ELEMENTS).map(([id, e]) => ({ id, title: e.title, domain: 'ims', ...e.run(project) }));
  const results = [...(wrong.length ? [{ id: 'table', title: 'The table of flows', domain: '', ...state('gap', { why: wrong }) }] : []), ...chosen(rows, args).map((r) => flowState(project, r)), ...elements];
  if (args.write) await write(results, { project, script: 'scripts/flow-map-check.mjs', wave: args.write, option: '--flow' });
  return print(results, { json: args.json, project, boundary: BOUNDARY });
}

if (startedDirectly(import.meta.url)) runCommand(run);
