/**
 * The closed vocabulary of record states, held on every write (M112, REQ-CONS-IND-008).
 *
 * The JSON files under `industry/` of the state folder say which records exist. Their `state` and
 * `rollup` fields hold one of the values of lib/evidence-index.mjs, and none of those is a verdict:
 * a record can be `present` or `attested`, never "compliant". guard-write.mjs judges the file a
 * Write or an Edit leaves; guard-bash.mjs judges the text a command writes inline.
 *
 * What it does not see: a file that a program or `cp` puts there, and a verdict in any other field
 * or in prose. A text that is not JSON is searched for the two fields as they are spelt.
 */
import path from 'node:path';

import { foldName } from './fold-name.mjs';
import { STATE_DIRS } from './names.mjs';

export const RECORD_STATE = 'record-state';
const FIELD = /"(state|rollup)"\s*:\s*("(?:[^"\\]|\\.)*"|[^\s,}\]]+)/g;
const parsed = (text) => { try { return JSON.parse(text); } catch { return undefined; } };

/** Is the absolute path `file` a JSON file under `industry/` of a state folder? */
export function isRecordFile(file) {
  // Asked about every write of a command: a name that is not JSON is not folded letter by letter.
  if (!/\.json$/iu.test(file)) return false;
  const parts = foldName(path.resolve(file)).split(/[\\/]+/);
  if (!parts.at(-1).endsWith('.json')) return false;
  return parts.some((name, i) => STATE_DIRS.includes(name) && parts[i + 1] === 'industry' && i + 2 < parts.length);
}

/** Every `{ field, value }` of the two names in `text`: as parsed, and as spelt, because a repeated key hides the first. */
function fieldsOf(text) {
  const out = [...text.matchAll(FIELD)].map(([, field, raw]) => ({ field, value: parsed(raw) ?? raw }));
  const todo = [parsed(text)];
  while (todo.length) {
    const at = todo.pop();
    if (at === null || typeof at !== 'object') continue;
    for (const [field, value] of Object.entries(at)) {
      if (!Array.isArray(at) && (field === 'state' || field === 'rollup')) out.push({ field, value });
      todo.push(value);
    }
  }
  return out;
}

/** The first field of `text` that holds another value, `{ field, value, allowed }`, or null. */
export async function strangeState(text) {
  const found = fieldsOf(String(text).replace(/^\uFEFF/, ''));
  if (!found.length) return null;
  const { ROLLUPS, STATES } = await import('./evidence-index.mjs');
  const allowed = { state: STATES, rollup: ROLLUPS };
  const bad = found.find(({ field, value }) => !allowed[field].includes(value));
  return bad ? { ...bad, allowed: allowed[bad.field] } : null;
}

export const recordStateReason = ({ field, value, allowed }, file) =>
  `Emberdoor gate \`${RECORD_STATE}\` blocked this write to \`${file}\`: the field \`${field}\` holds ${JSON.stringify(value).slice(0, 80)}, which is not a state of a record.\n`
  + `Allowed values of \`${field}\`: ${allowed.join(', ')}.\n`
  + 'They say what is on file. Whether a product meets a law or a standard is for the person named as owner to decide, so no value says it. This rule has no override.';
