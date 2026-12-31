#!/usr/bin/env node
// Does the repository show a practice of secure development? Reads, changes nothing, asks no network.
//
//   node check-repo-practices.mjs [--only <practice>] [--root <project>] [--json]
//
// Practices: disclosure, release-sbom, pinned-actions, lockfiles, dependency-updates, tests-on-pr, owners-and-rules,
// secret-scanning, accessibility-in-ci, api-times. Without --only it looks at each one. The checks of the pack std-secdev
// run this script, one practice each.
// Exit 0 nothing found; 1 a practice is not shown; 2 something could not be measured, or there was nothing to judge. 2 wins
// over 1, and what was found is still printed.
import { startedDirectly } from '../lib/entry.mjs';
import { readArgs, report, runCommand } from '../lib/check-command.mjs';
import { listFiles, realPathOf, textOf } from '../lib/files.mjs';
import { PRACTICES } from '../lib/repo-practices.mjs';

const BOUNDARY = 'this reads the files that git knows, by their names and words. It does not see a setting of the platform, another build system than GitHub Actions, or whether a step does what it is named after. A person judges a result of 0 before it counts.';

/** The files and three ways to read one: `read` reports what it cannot read, `peek` does not. */
function context(root, files, unmeasured) {
  const texts = new Map();
  const failed = new Set();
  const load = (file) => {
    if (!texts.has(file)) {
      const place = realPathOf(root, file);
      texts.set(file, place.why ? { why: place.why } : textOf(place.file));
    }
    return texts.get(file);
  };
  const complain = (file, why) => { if (!failed.has(file)) { failed.add(file); unmeasured.push(`${file} ${why}`); } };
  const read = (file) => { const { text, why } = load(file); if (why) { complain(file, why); return null; } return text; };
  const parse = (text) => { try { return JSON.parse(text.replace(/^\uFEFF/, '')); } catch { return undefined; } };
  return {
    files, read, unread: () => failed.size > 0,
    peek: (file) => { const { text, why } = load(file); return why ? null : text; },
    json: (file) => { const text = read(file); if (text === null) return null; const v = parse(text); if (v === undefined) { complain(file, 'is not JSON'); return null; } return v; },
    quietJson: (file) => parse(load(file).text ?? '') ?? null,
  };
}

export function run(argv) {
  const args = readArgs(argv, { values: ['--only'] });
  if (args.paths.length) args.problems.push(`${args.paths[0]} is not expected: this looks at the whole project`);
  if (args.only !== undefined && !Object.hasOwn(PRACTICES, args.only)) args.problems.push(`--only takes ${Object.keys(PRACTICES).join(', ')}, not "${args.only}"`);
  if (args.problems.length) throw new Error(args.problems.join('; '));
  const listed = listFiles(args.root, []);
  const unmeasured = [...listed.problems];
  const looked = args.only ? [args.only] : Object.keys(PRACTICES);
  const findings = looked.flatMap((practice) => {
    const { findings: found, nothing } = PRACTICES[practice](context(args.root, listed.files, unmeasured));
    if (nothing) unmeasured.push(`${practice}: ${nothing}`);
    return found.map((f) => ({ practice, ...f }));
  });
  return report({ practices: looked, findings, unmeasured: [...new Set(unmeasured)], boundary: BOUNDARY }, {
    json: args.json,
    say: (f) => `${f.practice}: ${f.file}${f.line ? `:${f.line}` : ''} ${f.message}`,
    last: `${looked.length} practice(s) looked at, ${findings.length} finding(s), ${unmeasured.length} not measured`,
  });
}

if (startedDirectly(import.meta.url)) runCommand(run);
