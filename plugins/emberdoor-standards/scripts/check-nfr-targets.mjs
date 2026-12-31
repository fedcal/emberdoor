#!/usr/bin/env node
// Which non-functional requirements say how a system must be and not how much? Reads, changes nothing.
//
//   node check-nfr-targets.mjs [--root <project>] [--json] [path ...]
//
// It reads requirement.v1 artifacts, one in a file or a list. With no path: every JSON file git knows in the project,
// and the blackboard of the project, which git ignores. Of each requirement of kind "non-functional" it reads the title and
// the "then" of every criterion, and looks for a number with a unit or a comparison, or a named level of a standard.
// Exit 0 each one has a target; 1 at least one has none; 2 something could not be measured, or there is no
// non-functional requirement to judge. 2 wins over 1, and what was found is still printed.
import fs from 'node:fs';
import path from 'node:path';
import { startedDirectly } from '../lib/entry.mjs';
import { readArgs, report, runCommand } from '../lib/check-command.mjs';
import { listFiles, realPathOf, textOf } from '../lib/files.mjs';
import { isNonFunctional, requirementsIn, withoutTarget } from '../lib/nfr-targets.mjs';
import { stateBases } from '../lib/state-folders.mjs';

const BOUNDARY = 'this sees that a number or a level is there. It does not say that it is the right one, that it can be measured in this project, or that the system reaches it.';

/** The JSON files of the blackboard, by their name in the project. */
function onBlackboard(root) {
  return stateBases(root).map((base) => path.join(base, 'blackboard')).filter((dir) => fs.existsSync(dir))
    .flatMap((dir) => fs.readdirSync(dir, { recursive: true }).map((f) => path.relative(root, path.join(dir, String(f))).split(path.sep).join('/')));
}

function readRequirements(root, files) {
  const unmeasured = [];
  const requirements = files.flatMap((file) => {
    const place = realPathOf(root, file);
    const { text, why } = place.why ? { why: place.why } : textOf(place.file);
    if (why) { unmeasured.push(`${file} ${why}`); return []; }
    try { return requirementsIn(JSON.parse(text.replace(/^\uFEFF/, ''))).map((r) => ({ file, r })); } catch {
      if (text.includes('requirement.v1')) unmeasured.push(`${file} names requirement.v1 and is not JSON`);
      return [];
    }
  });
  return { requirements, unmeasured };
}

export function run(argv) {
  const args = readArgs(argv);
  if (args.problems.length) throw new Error(args.problems.join('; '));
  const listed = listFiles(args.root, args.paths);
  const names = [...listed.files, ...(args.paths.length ? [] : onBlackboard(args.root))].filter((f) => f.toLowerCase().endsWith('.json'));
  const read = readRequirements(args.root, [...new Set(names)]);
  const judged = read.requirements.filter(({ r }) => isNonFunctional(r));
  const unmeasured = [...listed.problems, ...read.unmeasured];
  if (!judged.length) unmeasured.push(`no non-functional requirement.v1 among ${read.requirements.length} requirement(s) in ${names.length} JSON file(s)`);
  const findings = judged.filter(({ r }) => withoutTarget(r)).map(({ file, r }) => ({ file, id: r.id ?? null, title: r.title ?? null }));
  return report({ findings, unmeasured, checked: judged.length, boundary: BOUNDARY }, {
    json: args.json,
    say: (f) => `no measurable target: ${f.id} "${f.title}" in ${f.file}`,
    last: `${judged.length} non-functional requirement(s) read, ${findings.length} finding(s), ${unmeasured.length} not measured`,
  });
}

if (startedDirectly(import.meta.url)) runCommand(run);
