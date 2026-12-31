/**
 * `emberdoor delivery status [<item or release>] [--fetch]` (REQ-DELIV-016, -054): what the record holds.
 * Offline unless --fetch. It shows the recorded state; `reconcile` is what asks the platforms again.
 *
 * Exit: 0 shown; 1 the record has a problem, a red result stands against a task, or it does not hold what was asked; 2 no record here.
 */
import { RECORD_BRANCH } from './record-git.mjs';
import { nearEnd } from './record-format.mjs';
import { openLedger } from './verify-ledger.mjs';
import { waitsFor } from './states.mjs';
import { stateLabel } from './labels.mjs';
import { linkFor } from './links.mjs';
import { changesIn, overlapsOf } from './overlap.mjs';
import { sameAccount, cannotPromote, decisionsIn, weakestOf } from './decisions.mjs';
import { counting, entries, reconciledIn } from './history.mjs';
import { releaseRef } from './late.mjs';
import { recordedIn } from './confirmations.mjs';
import { deliveredBy, isInRelease, lists, storyOf } from './production.mjs';
import { isSuccess, recordedProblems } from './results.mjs';
import { isAfter, passed } from './facts.mjs';
import { clean } from './text.mjs';

/** What began on the commit after its checks had passed, while the last step is the one that this caused. */
const UNSETTLED = 'unsettled/';
const unsettledBy = ({ from, to, cause }) => (from === 'mergeable' && to === 'in_verification' && cause.ref.startsWith(UNSETTLED) ? cause.ref.slice(UNSETTLED.length) : null);

/**
 * A red result that stands against a task whose record says that all went well: it was seen, and the steps could not be
 * computed again. It is of a commit that the task was ready to merge with, and no later pass of the same test followed.
 */
function redAgainst(steps, results = []) {
  if (!isSuccess('task', steps.at(-1).to)) return null;
  const tested = new Set(steps.flatMap((s) => s.evidence).filter((e) => e.kind === 'candidate').map((e) => e.commit));
  const madeUp = (red) => results.some((r) => passed(r) && r.test === red.test && r.commit === red.commit && r.environment === red.environment && isAfter(r, red));
  return results.find((r) => r.status === 'fail' && tested.has(r.commit) && !madeUp(r))?.ref ?? null;
}

/** What only a release has: its items, whose word it rests on, and whether that word is enough for production. */
function releasePart(steps, tenant) {
  const decisions = decisionsIn(steps, tenant);
  return {
    items: steps[0].evidence.filter((e) => e.kind === 'item').map((e) => e.ref.slice('item/'.length)),
    enforcement: weakestOf(decisions), cannotPromote: cannotPromote(steps.at(-1).to, decisions), decisions,
  };
}

/**
 * The words that the last step rests on. Whether the platform still asks for a review of them (lib/review.mjs) is a
 * question to the platform, and none is asked here, so that is said beside them.
 */
function wordsOf(step) {
  const said = recordedIn(step);
  return said ? { ...said, review: 'not-looked-at' } : null;
}

/** The releases that were live with a task, and the bad results that the record holds against each. The platforms are not asked. */
function productionPart(id, steps, { subjects, results }) {
  if (!isInRelease(counting(steps).at(-1).to)) return [];
  const named = deliveredBy(steps);
  const releases = [...subjects.release].filter(([rid, s]) => s.length && (lists(s, id) || named.has(releaseRef(rid))))
    .map(([rid, s]) => ({ id: rid, steps: s, listed: lists(s, id), problems: recordedProblems(results.release.get(rid) ?? [], s) }));
  return storyOf(steps, releases);
}

function entry(kind, id, recorded, { tenant, now, ledger }) {
  const steps = counting(recorded);
  const last = steps.at(-1);
  const since = entries(steps).at(-1).at;
  // The last assignee found in the tracker, as an account id: the record holds no name.
  const assignee = steps.flatMap((s) => s.evidence).findLast((e) => e.kind === 'item' && e.account)?.account ?? null;
  // Whoever had it just before: what they did not push is on their machine only.
  const assignedBefore = steps.flatMap((s) => s.evidence).findLast((e) => e.kind === 'item' && e.account && !sameAccount(e.account, assignee))?.account ?? null;
  const item = steps.flatMap((s) => s.evidence).findLast((e) => e.kind === 'item') ?? null;
  return {
    id, state: last.to, stateLabel: stateLabel(tenant, kind, last.to), since, ageSeconds: Math.max(0, Math.floor((now - Date.parse(since)) / 1000)),
    waitsFor: waitsFor(kind, last.to), cause: { ...last.cause, link: linkFor(tenant, last.cause.ref) }, steps: recorded.length,
    link: linkFor(tenant, kind === 'task' ? item?.ref ?? `item/${id}` : `release/${id}`),
    reconciled: reconciledIn(recorded),
    ...(kind === 'task' ? { assignment: last.assignment ?? 0, assignee, assignedBefore, unsettled: unsettledBy(recorded.at(-1)), red: redAgainst(steps, ledger.results.task.get(id)), confirmed: wordsOf(last), production: productionPart(id, recorded, ledger) } : releasePart(steps, tenant)),
  };
}

/** The pairs of open tasks that change the same files; with a key, only the ones with that task. */
function overlapPart({ ledger, git }, key) {
  const { changes, notCompared } = changesIn(ledger, git);
  const mine = (id) => key === null || id === key;
  return { overlaps: overlapsOf(changes).filter((o) => o.tasks.some(mine)).map((o) => ({ ...o, files: o.files.map((f) => clean(f, 500)) })), notCompared: notCompared.filter(mine) };
}

export function status(ctx, { key = null, ...options } = {}) {
  const base = { command: 'status', format: 1, tenant: null, record: { branch: RECORD_BRANCH, tip: null, fetchedAt: null }, problems: [], notice: null, tasks: [], releases: [], overlaps: [], notCompared: [] };
  const o = openLedger(ctx, options);
  if (o.problem) return { ...base, ...o.problem, verdict: 'could-not-measure' };
  const now = ctx.now?.() ?? Date.now();
  const list = (kind) => [...o.ledger.subjects[kind]].filter(([id, s]) => s.length && (key === null || id === key))
    .map(([id, steps]) => entry(kind, id, steps, { tenant: o.tenant, now, ledger: o.ledger }))
    .sort((a, b) => (a.since < b.since ? 1 : a.since > b.since ? -1 : a.id < b.id ? -1 : 1));
  const problems = [...(o.rewritten ? [{ path: RECORD_BRANCH, message: 'the branch was rewritten or removed since this clone last read it' }] : []), ...o.ledger.problems]
    .map((p) => ({ path: clean(p.path), message: p.message }));
  const report = { ...base, tenant: o.tenant.tenant, record: { branch: RECORD_BRANCH, tip: o.tip, fetchedAt: o.fetchedAt }, problems, notice: nearEnd(o.ledger.size), tasks: list('task'), releases: list('release'), ...overlapPart(o, key) };
  if (key !== null && !report.tasks.length && !report.releases.length) return { ...report, verdict: 'unknown', exitCode: 1, reason: `the record holds no task and no release called ${clean(key)}` };
  return problems.length || report.tasks.some((t) => t.red) ? { ...report, verdict: 'findings', exitCode: 1, reason: null } : { ...report, verdict: 'shown', exitCode: 0, reason: null };
}
