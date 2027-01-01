/**
 * The withdrawn editions a person accepted, from the file that already holds this project's exceptions:
 *
 *   .emberdoor/overrides.json   { "overrides": [{ "gate": "old-edition:<id of the entry>", "reason": "...", "expires": "YYYY-MM-DD" }] }
 *
 * The rules are those of a gate's override: the first entry for an id wins, and one that has ended, or has
 * no last day, excuses nothing. A reason is needed too. The gates of emberdoor-core keep an agent from
 * writing this file unasked. Whatever is wrong with an entry leaves the citation a finding.
 */
import fs from 'node:fs';
import path from 'node:path';
import { isDay } from './plain-values.mjs';
import { realPathOf, textOf } from './files.mjs';

const PLACE = '.emberdoor/overrides.json';
const PREFIX = 'old-edition:';

function wrongWith(entry, row, today) {
  if (row?.status !== 'withdrawn') return 'the catalogue holds no withdrawn edition with this id';
  if (typeof entry.reason !== 'string' || !entry.reason.trim()) return 'it gives no reason';
  if (!isDay(entry.expires)) return 'it needs its last day, "expires", as YYYY-MM-DD';
  return entry.expires < today ? `it ended on ${entry.expires}` : null;
}

/** { byId, unused, problems }: the exceptions in force, those that are not and why, and why the file could not
 * be read. `today` is the real day, never the one of --on: a day in the past brings no ended exception back. */
export function readExceptions(root, rows, today) {
  const none = { byId: new Map(), unused: [], problems: [] };
  try { fs.lstatSync(path.join(root, PLACE)); } catch (e) { if (e?.code === 'ENOENT') return none; }
  const place = realPathOf(root, PLACE);
  const { text, why } = place.why ? place : textOf(place.file);
  if (why) return { ...none, problems: [`the exceptions in ${PLACE}: it ${why}`] };
  let entries;
  try { entries = JSON.parse(text)?.overrides; } catch { /* said below */ }
  if (!Array.isArray(entries)) return { ...none, problems: [`the exceptions in ${PLACE}: it is not JSON with a list "overrides"`] };
  const rowOf = new Map(rows.map((r) => [r.id, r]));
  const first = new Map();
  for (const e of entries) if (typeof e?.gate === 'string' && e.gate.startsWith(PREFIX) && !first.has(e.gate)) first.set(e.gate, e);
  const judged = [...first.values()].map((e) => ({ e, id: e.gate.slice(PREFIX.length), row: rowOf.get(e.gate.slice(PREFIX.length)) }))
    .map((x) => ({ ...x, wrong: wrongWith(x.e, x.row, today) }));
  return {
    byId: new Map(judged.filter((x) => !x.wrong).map((x) => [x.id, { reason: x.e.reason.trim(), expires: x.e.expires }])),
    unused: judged.filter((x) => x.wrong).map((x) => `${x.e.gate}: ${x.wrong}`),
    problems: [],
  };
}
