/**
 * The reduced copy of a receipt that goes into the record (REQ-DELIV-035). Pure functions. Node standard library only.
 *
 *   reduce(receipt, { tenant, commit, tree, publishedAt }) -> entry
 *   whyNot(receipt, commit, kernel)     -> null | why this receipt opens nothing
 *   placeOfEvidence(path)               -> { commit, kind } | null
 *   evidenceFileOf(entry)               -> { path, bytes }
 *   problemInEvidence(entry, place, { tenant }) -> null | what is wrong with its form
 *
 * The whole receipt stays on the developer's machine: it holds paths, command lines and the id of a session. The copy is
 * built from a list of what may be in it, never by taking things out, so a new field of `receipt.v1` cannot leak through.
 * It holds a commit, a tree, a state, the kinds of command with how each ended, and ids of acceptance criteria.
 *
 * NOBODY CONFIRMS IT. A receipt is what a developer's machine says of itself, and whoever may write to the branch can add
 * one by hand. So it opens nothing alone: the run of the project's own CI on the same commit has to be green as well.
 */
import { utcSeconds } from './text.mjs';

const COMMIT = /^[a-f0-9]{40,64}$/;
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const NAME = /^[a-z][a-z0-9-]{0,40}$/;
const CRITERION = /^AC-\d{1,4}$/;
const RESULTS = ['pass', 'fail', 'could-not-measure'];
const KEYS = 'format,tenant,kind,commit,tree,state,uncommittedFiles,commands,acceptance,at,publishedAt';
const MAX_COMMANDS = 200;
/** The states that a person or a stage may report as done (emberdoor-core/lib/receipt.mjs). */
export const DONE = Object.freeze(['verified', 'accepted']);

const nameOr = (v) => (typeof v === 'string' && NAME.test(v) ? v : null);
const criteria = (v) => (Array.isArray(v) ? v.filter((x) => CRITERION.test(x)).slice(0, MAX_COMMANDS) : []);
const endOf = (c) => (c.exitCode === 0 || c.provedBy === 'output' ? 'pass' : Number.isInteger(c.exitCode) ? 'fail' : 'could-not-measure');

export function reduce(receipt, { tenant, commit, tree, publishedAt }) {
  const { acceptance: a } = receipt;
  return {
    format: 1, tenant, kind: 'receipt', commit, tree, state: nameOr(receipt.state), uncommittedFiles: receipt.git.changedFiles.length,
    commands: receipt.commands.slice(-MAX_COMMANDS).map((c) => ({ kind: nameOr(c.kind), runner: nameOr(c.runner), result: endOf(c), afterLastEdit: c.startedAfterLastEdit === true })),
    acceptance: a ? { met: criteria(a.met), unmet: criteria(a.unmet), unverified: criteria(a.unverified) } : null,
    at: utcSeconds(Date.parse(receipt.createdAt)), publishedAt,
  };
}

export function whyNot(receipt, commit, kernel) {
  if (!receipt.git?.commit || !commit.startsWith(receipt.git.commit)) return 'it is about another commit';
  if (receipt.git.changedFiles.length) return `${receipt.git.changedFiles.length} files were not committed when it was made, so it is not about this commit`;
  if (!DONE.includes(receipt.state)) return `its state is ${nameOr(receipt.state) ?? 'unknown'}, and only verified or accepted counts`;
  return kernel.receiptProblems(receipt).length ? 'it contradicts itself' : null;
}

export function placeOfEvidence(file) {
  const m = /^evidence\/([a-f0-9]{40,64})\/(receipt)\.json$/.exec(file);
  return m ? { commit: m[1], kind: m[2] } : null;
}

const bytesOf = (entry) => Buffer.from(`${JSON.stringify(entry, null, 2)}\n`, 'utf8');
export const evidenceFileOf = (entry) => ({ path: `evidence/${entry.commit}/${entry.kind}.json`, bytes: bytesOf(entry) });
export const evidenceRef = (entry) => `evidence/${entry.commit}/${entry.kind}.json`;

const isCommand = (c) => c && Object.keys(c).join() === 'kind,runner,result,afterLastEdit' && [c.kind, c.runner].every((v) => v === null || NAME.test(v)) && RESULTS.includes(c.result) && typeof c.afterLastEdit === 'boolean';
const isAcceptance = (a) => a === null || (a && Object.keys(a).join() === 'met,unmet,unverified' && Object.values(a).every((l) => Array.isArray(l) && l.every((x) => CRITERION.test(x))));

export function problemInEvidence(e, place, { tenant }) {
  if (!e || typeof e !== 'object' || Object.keys(e).join() !== KEYS) return 'its fields';
  if (e.format !== 1 || e.kind !== place.kind || e.commit !== place.commit) return 'it says it is something else than its place';
  if (e.tenant !== tenant) return 'it belongs to another tenant';
  if (!COMMIT.test(e.tree) || !NAME.test(e.state ?? '') || !(Number.isSafeInteger(e.uncommittedFiles) && e.uncommittedFiles >= 0)) return 'its commit, its state or its files';
  if (![e.at, e.publishedAt].every((t) => TIME.test(t) && Number.isFinite(Date.parse(t)))) return 'its time';
  if (!Array.isArray(e.commands) || e.commands.length > MAX_COMMANDS || !e.commands.every(isCommand)) return 'its commands';
  return isAcceptance(e.acceptance) ? null : 'its acceptance criteria';
}
