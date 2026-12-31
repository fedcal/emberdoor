/**
 * The gates that were looked at in the waves of an engagement (ROADMAP M114, REQ-CONS-ORG-030). Node standard library only.
 * The folder of the check results keeps the last answer only; a gate that failed and passed later would leave no trace, and
 * it is the failure that comes back in the next piece of work.
 *
 *   keepGate(root, wave, rows)   one line in gates.jsonl beside the engagements; none for a wave of no engagement
 *   gatesOf(root, id)            { looked, failed: [key] }; throws when the file cannot be read
 */

import path from 'node:path';

import { paths } from './emberdoor.mjs';
import { FOLDER } from './engagement.mjs';
import { entry, readText, why } from './read-whole.mjs';
import { safeAppend } from './safe-write.mjs';

const GATES_FILE = 'gates.jsonl';
const place = (root, name) => path.join(paths(root).base, FOLDER, name);

export function keepGate(root, wave, rows) {
  const id = /^(eng-[0-9]{4,})\./.exec(wave)?.[1];
  if (!id || !entry(place(root, `${id}.json`))) return;
  const keys = (state) => rows.filter((r) => r.state === state).map((r) => r.key);
  safeAppend(root, place(root, GATES_FILE), `${JSON.stringify({ seen: new Date().toISOString(), wave, failed: keys('fail'), passed: keys('pass').length, unmeasured: rows.length - keys('fail').length - keys('pass').length })}\n`);
}

export function gatesOf(root, id) {
  const file = place(root, GATES_FILE);
  if (!entry(file)) return { looked: 0, failed: [] };
  let rows;
  try { rows = readText(file).split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l)); } catch (e) { throw new Error(`${GATES_FILE} cannot be read (${e instanceof SyntaxError ? 'a line is not JSON' : why(e)}), so whether a gate failed is not known`); }
  const mine = rows.filter((r) => String(r.wave).startsWith(`${id}.`));
  return { looked: mine.length, failed: [...new Set(mine.flatMap((r) => r.failed))] };
}
