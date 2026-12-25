#!/usr/bin/env node
// Is there a number like a payment card number in the files of a project? Reads, changes nothing.
//
//   node check-card-numbers.mjs [--root <project>] [--allow images] [--json] [path ...]
//
// With no path: every file git knows in the project. A path is taken from the project's folder and read whole, also
// what git ignores in it, such as a folder of logs. A finding is 13 to 19 digits that begin with 2 to 6 and pass the
// Luhn check digit; only the last four are printed. A test number of a payment provider is a finding too.
// Exit 0 no such number and every file was read, or is an image that was allowed; 1 at least one; 2 something could
// not be measured. 2 wins over 1, and what was found is still printed.
import { startedDirectly } from '../lib/entry.mjs';
import { cardNumbersIn } from '../lib/card-numbers.mjs';
import { readArgs, report, runCommand } from '../lib/check-command.mjs';
import { listFiles, realPathOf, textOf } from '../lib/files.mjs';

const BOUNDARY = 'this finds numbers written in plain text that look like a card number. It does not see one that is encrypted, encoded, split or in a database, and it does not show that a project is outside the scope of PCI DSS.';

function scan(root, files, allow) {
  const findings = [];
  const unmeasured = [];
  const allowed = [];
  let read = 0;
  for (const file of files) {
    const place = realPathOf(root, file);
    const { text, why, image } = place.why ? { text: '', why: place.why } : textOf(place.file);
    if (!why) read += 1;
    else if (image && allow.includes('images')) allowed.push(file);
    else unmeasured.push(`${file} ${why}`);
    for (const found of cardNumbersIn(text)) findings.push({ file, ...found });
  }
  return { findings, unmeasured, allowed, read };
}

export function run(argv) {
  const args = readArgs(argv, { allow: ['images'] });
  if (args.problems.length) throw new Error(args.problems.join('; '));
  const listed = listFiles(args.root, args.paths);
  const seen = scan(args.root, listed.files, args.allow);
  const unmeasured = [...listed.problems, ...seen.unmeasured];
  if (!seen.read && !unmeasured.length) unmeasured.push('no file was read');
  const result = { ...seen, unmeasured, leftOut: listed.ignored, boundary: BOUNDARY };
  const last = [`${seen.read} files read, ${seen.findings.length} finding(s), ${unmeasured.length} not measured`,
    ...(seen.allowed.length ? [`${seen.allowed.length} images allowed, not read`] : []),
    ...(listed.ignored.length ? [`${listed.ignored.length} that git ignores are outside the scope`] : [])].join('; ');
  return report(result, { json: args.json, last, say: (f) => `card number: ${f.file}:${f.line} has ${f.digits} digits ending in ${f.ending} that pass the check digit` });
}

if (startedDirectly(import.meta.url)) runCommand(run);
