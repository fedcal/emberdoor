/**
 * Candidates for the memory that are not a person's words (ROADMAP M102): a pattern in Emberdoor's own
 * events, and facts imported from another project. One file each, in `scratch/candidates/`, which git
 * ignores. Nothing here writes a fact. The `memory-curator` agent writes one with `memory_write` after the
 * person's yes and then settles the candidate.
 *
 * A settled candidate keeps its file, with `state` accepted or dropped and without its text, so that the
 * same events or the same bundle do not propose it again.
 */
import fs from 'node:fs';
import path from 'node:path';
import { paths } from './emberdoor.mjs';
import { readInside, safeWrite } from './safe-write.mjs';

export const CANDIDATE_ID = /^[a-z0-9][a-z0-9-]{0,95}$/;
export const OUTCOMES = Object.freeze(['accepted', 'dropped']);

const folder = (root) => path.join(paths(root).scratch, 'candidates');
const fileOf = (root, id) => path.join(folder(root), `${id}.json`);

/** A project's own .gitignore may lack the scratch folder: what is private there ignores itself. */
export function ignoreScratch(root) {
  const ignore = path.join(paths(root).scratch, '.gitignore');
  if (!fs.existsSync(ignore)) safeWrite(root, ignore, '*\n');
}

export function readCandidate(root, id) {
  if (!CANDIDATE_ID.test(id ?? '')) return null;
  try {
    const c = JSON.parse(readInside(root, fileOf(root, id)) ?? 'null');
    return c && c.id === id && typeof c.kind === 'string' && typeof c.state === 'string' ? c : null;
  } catch { return null; }
}

/** Store `candidate`, unless one with its id was settled. Returns `new`, `updated` or `settled`. */
export function putCandidate(root, candidate) {
  const known = readCandidate(root, candidate.id);
  if (known && known.state !== 'pending') return 'settled';
  ignoreScratch(root);
  safeWrite(root, fileOf(root, candidate.id), `${JSON.stringify({ ...candidate, state: 'pending' }, null, 2)}\n`);
  return known ? 'updated' : 'new';
}

export function pendingCandidates(root) {
  let names;
  try { names = fs.readdirSync(folder(root)); } catch { return []; }
  return names.filter((n) => n.endsWith('.json')).sort().map((n) => readCandidate(root, n.slice(0, -5))).filter((c) => c?.state === 'pending');
}

/** Close a pending candidate. Returns false when there is none with that id. */
export function settleCandidate(root, id, outcome, now = new Date()) {
  const c = readCandidate(root, id);
  if (c?.state !== 'pending' || !OUTCOMES.includes(outcome)) return false;
  safeWrite(root, fileOf(root, id), `${JSON.stringify({ id, kind: c.kind, state: outcome, settledAt: now.toISOString() }, null, 2)}\n`);
  return true;
}
