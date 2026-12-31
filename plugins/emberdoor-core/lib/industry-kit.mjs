/**
 * What the kernel hands to the plugins of the industry line (emberdoor-industry, emberdoor-robotics), so that they
 * read facts, decisions, packs and git in one way. Node standard library only. lib/plugin-commands.mjs passes it.
 */
import fs from 'node:fs';
import path from 'node:path';

import { matchFiles } from './check-kinds.mjs';
import { runGit } from './safe-git.mjs';
import { safeWrite } from './safe-write.mjs';

export { matchFiles, confineTarget } from './check-kinds.mjs';
export { config } from './emberdoor.mjs';
export { chosenPacks, dayProblem, decidedNo, DECISIONS_DIR, decisionName, factValue, localToday, personProblem, PROFILE, readDecision, readFacts, readJson, reasonProblem, the } from './industry.mjs';
export { commandReaches } from './actuation.mjs';
export { evidenceOf, suggestedPacks } from './industry-evidence.mjs';
export { decisionsOf, industryPacks, openDecisions, packsById, settledFacts } from './industry-packs.mjs';
export { evaluatePredicate } from './packs.mjs';
export { findClaims, noticesFor } from './reserved-acts.mjs';
export { controlFiles, simulationState } from './simulation-state.mjs';
export { stateBase, stateName } from './state-folders.mjs';
export { signalListProblems } from './signals.mjs';

/** The output of git, or null when git cannot answer: no repository, no commit, no git. */
export function git(root, args) { try { return runGit(root, args, { maxBuffer: 40_000_000 }); } catch { return null; } }
export const writeFile = (root, file, text, options) => { fs.mkdirSync(path.dirname(file), { recursive: true }); return safeWrite(root, file, text, options); };

const braces = (g) => { const m = /^(.*?)\{([^{}]*)\}(.*)$/s.exec(g); return m ? m[2].split(',').flatMap((x) => braces(m[1] + x + m[3])) : [g]; };
const spec = (g) => `:(top,glob)${g}`;

/** Files of the project that match, without the state folders; `partial` when a folder could not be read. */
export function files(root, globs) {
  const out = new Set();
  let partial = false;
  for (const g of globs) {
    const r = matchFiles(root, g);
    if (r.overflow || r.unread?.length) partial = true;
    for (const f of r.files) out.add(f);
  }
  return { files: [...out].sort(), partial };
}

/**
 * Did something under `globs` change after `record` was last committed? { stale, names } or { unknown: why }.
 * A record that is changed or new in the working tree is newer than every commit.
 */
export function changedAfter(root, record, globs) {
  const top = git(root, ['rev-parse', '--show-prefix']);
  if (top === null) return { unknown: 'there is no git history to compare with' };
  const inTop = (f) => `${top.trim()}${f}`;
  const paths = globs.flatMap(braces).map((g) => spec(inTop(g)));
  const dirty = (specs) => (git(root, ['status', '--porcelain=v1', '--untracked-files=all', '--', ...specs]) ?? '').split('\n').filter(Boolean).map((l) => l.slice(3));
  if (dirty([`:(top,literal)${inTop(record)}`]).length) return { stale: false, names: [] };
  const last = git(root, ['log', '-1', '--format=%H', '--', `:(top,literal)${inTop(record)}`])?.trim();
  if (!last) return { unknown: 'the record was never committed' };
  const since = (git(root, ['log', '--name-only', '--format=', `${last}..HEAD`, '--', ...paths]) ?? '').split('\n').filter(Boolean);
  const names = [...new Set([...since, ...dirty(paths)])].filter((n) => n !== inTop(record));
  return { stale: names.length > 0, names };
}
