#!/usr/bin/env node
// Does the project keep the nine records that the ISO management system standards share?
//
//   node ims-check.mjs [--only I7] [--root <project>] [--on YYYY-MM-DD] [--from YYYY-MM-DD] [--write <wave>] [--json]
//
// The records stand in .emberdoor/ims/, once for all the standards a project adopted. The period is the year up to --on.
// --write leaves one check-result.v1 per element on the blackboard. --plugins-dir <folder> reads the registers of every
// plugin of a folder, enabled or not.
// Exit 0 no gap; 1 a record is missing or incomplete; 2 something could not be read, or nothing was measured.
// 2 wins over 1.
import { isDay } from '../lib/catalogue.mjs';
import { readArgs, runCommand } from '../lib/check-command.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { ELEMENTS, adoptedSystems } from '../lib/ims-elements.mjs';
import { openProject } from '../lib/kernel.mjs';
import { print, write } from '../lib/state-report.mjs';

const BOUNDARY = 'this reads whether the records are there, complete and in date. It does not judge what they say, and it does not say that a standard is met: that is for an auditor.';

export async function run(argv) {
  const args = readArgs(argv, { values: ['--only', '--on', '--from', '--write', '--plugins-dir'] });
  if (args.paths.length) args.problems.push(`${args.paths[0]} is not expected`);
  if (args.only !== undefined && !Object.hasOwn(ELEMENTS, args.only)) args.problems.push(`--only takes ${Object.keys(ELEMENTS).join(', ')}, not "${args.only}"`);
  for (const k of ['on', 'from']) if (args[k] !== undefined && !isDay(args[k])) args.problems.push(`--${k} needs a day as YYYY-MM-DD, not "${args[k]}"`);
  if (args.problems.length) throw new Error(args.problems.join('; '));
  const project = await openProject({ root: args.root, on: args.on, from: args.from, pluginsDir: args['plugins-dir'] });
  const results = (args.only ? [args.only] : Object.keys(ELEMENTS)).map((id) => ({ id, title: ELEMENTS[id].title, ...ELEMENTS[id].run(project) }));
  if (args.write) await write(results, { project, script: 'scripts/ims-check.mjs', wave: args.write });
  const { names, why } = adoptedSystems(project);
  const extra = [names?.length ? `One set of records for: ${names.join(', ')}` : `Which standards read these records: not known (${why ?? 'the profile adopts none'})`];
  return print(results, { json: args.json, project, boundary: BOUNDARY, extra, more: { sharedBy: names ?? null } });
}

if (startedDirectly(import.meta.url)) runCommand(run);
