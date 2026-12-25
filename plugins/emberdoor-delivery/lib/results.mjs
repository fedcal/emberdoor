/**
 * Every result of every run, and what they allow. Pure functions. Node standard library only.
 *
 * The steps say how far a task or a release came. They cannot say that a result was there and is gone,
 * because they are computed from the results that are there. So the record also keeps each result, once,
 * from the first time that a run of `reconcile` saw it: whatever it says, however late it came, whether
 * the steps could be written or not, for tasks and releases alike. One result is one entry and one file.
 *
 *   entriesOf(kind, facts, subject)  every result of these facts that is about the subject, as entries
 *   problemsIn(kind, facts, kept)    the one rule, below: [{ code, test, environment, ref, at }]
 *   recordedProblems(kept, steps)    the same for a release from the record alone, so without what is gone
 *   standing(input, settled)         `settled` (lib/settle.mjs) with the rule applied: what may be written
 *   problemInEntry(entry)            null | what is wrong with the form of one entry of the record
 *   entryId(entry), entryBytes(entry)
 *
 * THE RULE. A release does not become `live`, and a task is not a success, while the record holds a result that
 *   gone       can no longer be read on the platform as it was recorded: nothing makes up for it
 *   failed     is red
 *   unproven   skipped a test, ran none, or could not be measured
 * and, for the last two, no later complete run of the same test in the same place made up for it, on
 * something that holds what the result was about. `gone` and `unproven` are "could not measure", `failed`
 * says that a test is red. It asks nothing else: a test that the delivery file does not name counts too.
 *
 * For a task the results of a release count as well, from the moment it is in one: it is not `delivered`. Which
 * release that is, lib/production.mjs says. One that went wrong is answered by any later live one that holds every
 * merged change of the task with nothing against it, and by nothing else; what stands against the old one stays there.
 *   unread     a release is live, and it cannot be told whether it holds the changes: "could not measure". Where other
 *              work on the same lines is the cause, a person can say it (lib/confirmations.mjs). That answers this one and no other
 */
import { createHash } from 'node:crypto';
import { digestsKey, isAfter, passed, problemInTest, verdictOf } from './facts.mjs';
import { isHeld } from './history.mjs';
import { standsAgainst } from './production.mjs';
import { isFinal } from './states.mjs';

/** The states that say that all went well. Nothing enters them against the rule, and a task that was replaced is no way around it. */
const SUCCESS = Object.freeze({ release: ['live'], task: ['mergeable', 'merged', 'in_release', 'delivered', 'replaced'] });
export const isSuccess = (kind, state) => SUCCESS[kind].includes(state);
/** Ended without success: there is nothing left that a bad result could forbid. */
const endedOtherwise = (kind, state) => Boolean(state) && isFinal(kind, state) && !isSuccess(kind, state);

const hex = (text) => createHash('sha256').update(text).digest('hex');
const digestOf = (digests) => (digests?.length ? `sha256:${hex(digestsKey(digests))}` : null);

/** One result as the record keeps it, always with the same keys in the same order. */
function entryOf({ tenant, kind, id }, t) {
  return {
    format: 1, tenant, subject: { kind, id },
    test: t.kind, status: verdictOf(t), ran: t.ran, skipped: t.skipped, at: t.at, ref: t.ref,
    environment: t.environment ?? null, commit: t.commit ?? null, tree: t.tree ?? null, digests: digestOf(t.digests),
  };
}

export const entryBytes = (entry) => `${JSON.stringify(entry, null, 2)}\n`;
/** The name of an entry is the hash of what it says: two runs that saw the same result write the same file. */
export const entryId = (entry) => hex(entryBytes(entry));

/** A result of a release is one on any of its digests, or one that does not say on which: it could be. */
function isAbout(kind, facts, t) {
  if (kind === 'task' || !t.digests?.length) return true;
  return t.digests.some((d) => facts.digests.some((own) => own.component === d.component && own.digest === d.digest));
}

export function entriesOf(kind, facts, subject) {
  const all = facts.tests.filter((t) => isAbout(kind, facts, t)).map((t) => entryOf(subject, t));
  return [...new Map(all.map((e) => [entryId(e), e])).values()];
}

/** The commits that the changes of a task went through, in order, and where the last one of each change stands. */
function lineOf(facts) {
  const line = facts.changes.flatMap((c, change) => [...c.heads.map((h) => ({ ...h, change })), ...(c.merged ? [{ ...c.merged, change, merge: true }] : [])])
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  const built = new Map(facts.candidates.map((c) => [digestOf(c.digests), c]));
  const lastHead = (change) => line.findLastIndex((m) => m.change === change && !m.merge);
  return {
    line, tips: facts.changes.map((_, change) => lastHead(change)),
    commitOf: (e) => e.commit ?? built.get(e.digests)?.commit ?? null,
    treeOf: (e) => e.tree ?? built.get(e.digests)?.tree ?? null,
    placeOf: (commit) => line.findLastIndex((m) => m.commit === commit),
  };
}

/** The source trees that a change had after another one was merged. Two in that very second: which came last is not known. */
function treesAfter({ bases }, merged) {
  const then = bases.filter((b) => b.at === merged.at);
  return [...(then.length === 1 ? then : []), ...bases.filter((b) => b.at > merged.at)].map((b) => b.tree);
}

/**
 * Whether what a pass ran on holds the commit `there`, as far as the facts show it. In one change, a later
 * commit holds the ones before. Another change is held only once it was merged, by a later merge or by a
 * source tree of after its merge: that one change began or was tested later says nothing. Nothing of a
 * change that was closed without a merge goes on, so there any later commit will do.
 */
function holds(facts, { line, treeOf }, pass, here, there) {
  if (there < 0) return false;
  const [mine, theirs] = [line[here], line[there]];
  if (mine.commit === theirs.commit) return true;
  const { merged, closed } = facts.changes[theirs.change];
  if (mine.change === theirs.change || (closed && !merged)) return here > there;
  if (!merged || (!theirs.merge && theirs.at > merged.at)) return false;
  return mine.merge ? mine.at > merged.at : treesAfter(facts.changes[mine.change], merged).includes(treeOf(pass));
}

/** Whether a pass is about all that the other result was about: the same build, or a commit that holds the other one. */
function coverage(kind, facts) {
  if (kind === 'release') { const own = digestOf(facts.digests); return (pass) => pass.digests !== null && pass.digests === own; }
  const known = lineOf(facts);
  return (pass, other) => {
    const [mine, theirs] = [known.commitOf(pass), known.commitOf(other)];
    if (mine && mine === theirs) return true;
    const [here, there] = [known.placeOf(mine), known.placeOf(theirs)];
    if (here < 0) return false;
    // Nobody knows where that commit stands, so the pass has to hold the last one of every change.
    return there < 0 ? known.tips.every((tip) => holds(facts, known, pass, here, tip)) : holds(facts, known, pass, here, there);
  };
}

/** The results that the steps of an old record name as holding the release (lib/history.mjs). */
const oldHolds = (steps) => steps.filter(isHeld).flatMap((s) => s.evidence.map((e) => ({ ...e, at: s.at, test: null, environment: e.environment ?? null })));
const saysSo = (hold) => (t) => t.ref === hold.ref && (t.environment ?? null) === hold.environment && t.at <= hold.at && verdictOf(t) === hold.status;

/** The entries that are not a pass, and that no later pass makes up for. */
function openAmong(list, covers) {
  const madeUp = (e) => list.some((p) => passed(p) && p.test === e.test && p.environment === e.environment && isAfter(p, e) && covers(p, e));
  return list.filter((e) => !passed(e) && !madeUp(e));
}
const named = (code, list) => list.map(({ test, environment, ref, at }) => ({ code, release: null, test, environment, ref, at }))
  .sort((a, b) => (`${a.at} ${a.ref} ${a.test}` < `${b.at} ${b.ref} ${b.test}` ? -1 : 1));

export function problemsIn(kind, facts, kept, steps = []) {
  const there = new Set(kept.length ? facts.tests.map((t) => entryId(entryOf({ tenant: kept[0].tenant, ...kept[0].subject }, t))) : []);
  const present = kept.filter((e) => there.has(entryId(e)));
  const gone = [...kept.filter((e) => !there.has(entryId(e))), ...oldHolds(steps).filter((h) => !facts.tests.some(saysSo(h)))];
  const open = openAmong(present, coverage(kind, facts));
  return [...named('failed', open.filter((e) => e.status === 'fail')), ...named('gone', gone), ...named('unproven', open.filter((e) => e.status !== 'fail'))];
}

/** What the record alone can say against a release: the bad results that it holds, and that no later one of it makes up for. */
export function recordedProblems(kept, steps) {
  const { digests = [] } = steps[0]?.evidence.find((e) => e.kind === 'release') ?? {};
  const open = openAmong(kept, coverage('release', { digests }));
  return [...named('failed', open.filter((e) => e.status === 'fail')), ...named('unproven', open.filter((e) => e.status !== 'fail'))];
}

/** Which of the new steps may be written. What a task went through before the last one is history, and stays. */
function allowedOf(kind, added, own) {
  // Without what is gone nothing can be judged, but a subject may always end without success.
  if (own.some((p) => p.code === 'gone')) return endedOtherwise(kind, added.at(-1)?.to) ? added : [];
  return own.length ? added.slice(0, added.findLastIndex((s) => !isSuccess(kind, s.to)) + 1) : added;
}

/**
 * `input` = { kind, id, tenant, facts, kept, steps, releases, holds }: `kept` are the entries of the record,
 * `steps` its steps, `releases` the ones that concern a task, each with its own `problems` (lib/production.mjs
 * says which of them count, and lib/settle.mjs lets none of them deliver against the rule). Gives back `settled` with
 *   results    the entries to add: they are written whatever the outcome is
 *   problems   what the rule found; `release` names the release for one that is not of the subject itself
 *   added, steps, outcome, reason    changed where the rule forbids what the steps alone would allow
 */
export function standing({ kind, id, tenant, facts, kept, steps, releases = [], holds }, settled) {
  const known = new Set(kept.map(entryId));
  const results = entriesOf(kind, facts, { tenant: tenant.tenant, kind, id }).filter((e) => !known.has(entryId(e)));
  const found = problemsIn(kind, facts, [...kept, ...results], steps);
  const itsRelease = kind === 'task' ? standsAgainst(settled.steps, releases, holds) : [];
  const added = allowedOf(kind, settled.added, found);
  const after = [...steps, ...added];
  const own = endedOtherwise(kind, after.at(-1)?.to) ? found.filter((p) => p.code === 'gone') : found;
  const out = { ...settled, added, steps: after, results, problems: [...own, ...itsRelease] };
  // A record that the facts contradict stays refused, unless what arrived late explains it.
  if (settled.outcome !== 'ok' && !settled.canReconcile) return out;
  const gone = own.find((p) => p.code === 'gone');
  if (gone) return { ...out, outcome: 'could-not-measure', reason: `${gone.ref} is in the record, and the platform does not give it any more as it was` };
  const unproven = own.length > 0 && !own.some((p) => p.code === 'failed');
  return settled.outcome === 'refused' && unproven ? { ...out, outcome: 'could-not-measure' } : out;
}

const KEYS = ['format', 'tenant', 'subject', 'test', 'status', 'ran', 'skipped', 'at', 'ref', 'environment', 'commit', 'tree', 'digests'].join();
export function problemInEntry(entry) {
  if (!entry || typeof entry !== 'object' || Object.keys(entry).join() !== KEYS) return 'its fields';
  if (entry.format !== 1) return 'format';
  if (entry.digests !== null && !/^sha256:[a-f0-9]{64}$/.test(entry.digests)) return 'digests';
  // `digests` is a hash here, and the tenant and the subject are compared with the place (lib/ledger.mjs).
  const { format, tenant, subject, test, digests, ...rest } = entry;
  return problemInTest({ ...rest, kind: test });
}
