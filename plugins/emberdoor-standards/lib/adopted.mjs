/** Which standards a project says it adopted: the facts "adopts.*" of its profile. Node standard library only. */
import fs from 'node:fs';
import path from 'node:path';
import { readJson } from './standards-catalogue.mjs';
import { stateBase } from './state-folders.mjs';

/** The profile that the compliance scan writes too: one file for the facts of a project. */
export const profileFile = (root) => path.join(stateBase(root), 'compliance', 'profile.json');

/** { facts, file, absent } or { why }. Without a file there are no facts, which is not the same as false. */
export function profileOf(root) {
  const file = profileFile(root);
  if (!fs.existsSync(file)) return { facts: {}, file, absent: true, draft: false };
  const { value, why } = readJson(file);
  if (why) return { why };
  const facts = value?.facts;
  if (facts === null || typeof facts !== 'object' || Array.isArray(facts)) return { why: `${file} holds no "facts"` };
  const odd = Object.entries(facts).filter(([, v]) => v !== true && v !== false && v !== 'unknown').map(([k]) => k);
  if (odd.length) return { why: `${file}: a fact is true, false or "unknown", without quotation marks around true and false. Look at ${odd.slice(0, 5).join(', ')}` };
  return { facts, file, absent: false, draft: typeof value.confirmedBy !== 'string' || !value.confirmedBy.trim() };
}

/** What every report says first when nobody confirmed the facts it rests on, or null. */
export function profileNote(root) {
  const { why, absent, draft } = profileOf(root);
  if (why) return `The project profile cannot be read: ${why}`;
  if (absent) return 'There is no project profile: nothing says which standards were adopted or which facts are true.';
  return draft ? 'DRAFT PROFILE: nobody confirmed the facts of the project (confirmedBy is empty), so what applies and what was adopted can change.' : null;
}

/** Facts "adopts.*" that are true and that no row knows: a misspelt one must not disappear in silence. */
export const strangeAdoptions = (rows, facts) => Object.keys(facts).filter((f) => f.startsWith('adopts.') && facts[f] === true && !rows.some((r) => r.adopts === f));

/** The rows that a project adopted. Only true counts: "unknown" is a question, not a yes. */
export const adoptedIn = (rows, facts) => rows.filter((r) => r.adopts && facts[r.adopts] === true);
