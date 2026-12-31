/**
 * The switch of the notice of a reserved act, in the action ledger (ROADMAP M112, REQ-CONS-ORG-037). Node standard library
 * only. The person changes a file by hand and no hook sees that, so the first engagement command that writes afterwards
 * records it: one row when the switch is seen off, one when it is seen on again. The row says when it was seen, not when it
 * was changed, nor by whom.
 *
 *   recordSwitch(root, value)   null, or a sentence for the person when it could not be recorded
 */

import path from 'node:path';

import { config, paths } from './emberdoor.mjs';
import { RULES_FILE } from './engagement-rules.mjs';
import { entry, readText, why } from './read-whole.mjs';
import { safeAppend } from './safe-write.mjs';

const KEY = 'boundaryNotice';
const PREFIX = `${KEY}: `;

/** The state in the last row about it; `on`, as shipped, when there is none. */
function last(file) {
  const rows = readText(file).split('\n').filter((l) => l.includes(`"${PREFIX}`)).map((l) => JSON.parse(l)).filter((r) => r.class === 'setting');
  return rows.at(-1)?.action.slice(PREFIX.length) ?? 'on';
}

export function recordSwitch(root, value) {
  const { base } = paths(root);
  const file = path.join(base, 'audit', 'actions.jsonl');
  try {
    const kept = Boolean(entry(file));
    // Never the first row of a ledger: one that exists is read as "every action was recorded".
    if (!kept) return value === 'off' ? `${KEY} is off, and this project keeps no action ledger to record it in` : null;
    if (config(root).business?.actionLedger === false || last(file) === value) return null;
    const target = path.relative(root, path.join(base, RULES_FILE)).split(path.sep).join('/');
    const row = { ts: new Date().toISOString(), agent: 'the engagement command', agentId: null, sessionId: null, class: 'setting', tool: 'engagement', action: `${PREFIX}${value}`, target, permissionMode: null, outcome: 'ok', authorisedBy: null };
    safeAppend(root, file, `${JSON.stringify(row)}\n`);
    return null;
  } catch (e) { return `${KEY} is ${value}, and the action ledger could not be written (${e instanceof SyntaxError ? 'a line is not JSON' : why(e)})`; }
}
