#!/usr/bin/env node
// Writes the empty records of a management system into .emberdoor/ims/, and its runbook into .emberdoor/runbooks/.
//
//   node ims-start.mjs [--root <project>] [--dry-run] [--json]
//
// A file that is already there is never changed. Exit 0 done, or nothing to do; 2 it could not write.
import path from 'node:path';
import { readArgs, runCommand } from '../lib/check-command.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { missingFiles } from '../lib/ims-start.mjs';
import { openProject } from '../lib/kernel.mjs';

export async function run(argv) {
  const args = readArgs(argv, { allow: ['--dry-run'] });
  if (args.paths.length) args.problems.push(`${args.paths[0]} is not expected`);
  if (args.problems.length) throw new Error(args.problems.join('; '));
  const project = await openProject({ root: args.root });
  const files = missingFiles(project);
  if (!args['dry-run']) for (const { file, text } of files) project.kernel.write.safeWrite(args.root, file, text);
  const names = files.map(({ file }) => path.relative(args.root, file).split(path.sep).join('/'));
  if (args.json) console.log(JSON.stringify({ code: 0, written: !args['dry-run'], files: names }, null, 2));
  else console.log(names.length ? [`${args['dry-run'] ? 'Would write' : 'Wrote'}:`, ...names.map((n) => `   ${n}`), 'Every file is empty until a person fills it in.'].join('\n') : 'Every record is already there. Nothing was changed.');
  return 0;
}

if (startedDirectly(import.meta.url)) runCommand(run);
