/**
 * The switch of the notice of a reserved act, in the firm's own record (ROADMAP M112, REQ-CONS-ORG-037). Node standard
 * library only. The person changes a file by hand and no hook sees that, so the first engagement command that writes
 * afterwards records it: one row when the switch is seen off, one when it is seen on again. The row says when it was seen,
 * not when it was changed, nor by whom.
 *
 * The record is switches.jsonl beside the engagements, never the action ledger: only hooks write there (fact-0013).
 *
 *   recordSwitch(root, value)   null, or a sentence for the person when it could not be recorded
 */

import path from 'node:path';

import { paths } from './emberdoor.mjs';
import { FOLDER } from './engagement.mjs';
import { RULES_FILE } from './engagement-rules.mjs';
import { entry, readText, why } from './read-whole.mjs';
import { safeAppend } from './safe-write.mjs';

const KEY = 'boundaryNotice';
export const SWITCHES_FILE = 'switches.jsonl';

/** The value in the last row about it; `on`, as shipped, when there is none. */
function last(file) {
  if (!entry(file)) return 'on';
  return readText(file).split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l)).findLast((r) => r.rule === KEY)?.value ?? 'on';
}

export function recordSwitch(root, value) {
  const { base } = paths(root);
  const file = path.join(base, FOLDER, SWITCHES_FILE);
  try {
    if (last(file) === value) return null;
    const from = path.relative(root, path.join(base, RULES_FILE)).split(path.sep).join('/');
    safeAppend(root, file, `${JSON.stringify({ seen: new Date().toISOString(), rule: KEY, value, from })}\n`);
    return null;
  } catch (e) { return `${KEY} is ${value}, and ${SWITCHES_FILE} could not be written (${e instanceof SyntaxError ? 'a line is not JSON' : why(e)})`; }
}
