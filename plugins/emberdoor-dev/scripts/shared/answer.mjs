/**
 * What the check scripts of a stack pack share. Node standard library only.
 *
 * A script prints { findings: [{ file, line?, text, severity? }], unknown: [reason], heuristic? } and
 * ends with 0 (nothing found), 1 (a finding) or 2 (something could not be told and nothing was found).
 * `heuristic: true` marks a 0 that a person must confirm; the pack runner reports it as review.
 */

import { printJson } from '../../lib/printable.mjs';

export const nothing = Object.freeze({ findings: [], unknown: [] });
/** Nothing seen by a check that cannot prove absence. */
export const nothingSeen = Object.freeze({ findings: [], unknown: [], heuristic: true });
export const found = (...findings) => ({ findings, unknown: [] });
export const unknown = (...reasons) => ({ findings: [], unknown: reasons });

export const merge = (answers) => ({
  findings: answers.flatMap((a) => a.findings),
  unknown: [...new Set(answers.flatMap((a) => a.unknown))],
  ...(answers.some((a) => a.heuristic) ? { heuristic: true } : {}),
});

export const lineAt = (text, index) => text.slice(0, index).split('\n').length;

/** Run the check named on the command line in the current directory, print its answer, set the exit code. */
export function run(checks) {
  const name = process.argv[2] ?? '';
  const answer = Object.hasOwn(checks, name) ? checks[name](process.cwd()) : unknown(`usage: check.mjs ${Object.keys(checks).join(' | ')}`);
  console.log(printJson(answer));
  process.exitCode = answer.findings.length ? 1 : answer.unknown.length ? 2 : 0;
}
