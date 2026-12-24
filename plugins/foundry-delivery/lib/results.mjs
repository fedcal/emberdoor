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
 *   standing(input, settled)         `settled` (lib/settle.mjs) with the rule applied: what may be written
 *   problemInEntry(entry)            null | what is wrong with the form of one entry of the record
 *   entryId(entry), entryBytes(entry)
 *
 * THE RULE. A release does not become `live`, and a task is not a success, while the record holds a result that
 *   gone       can no longer be read on the platform as it was recorded: nothing makes up for it
 *   failed     is red
 *   unproven   skipped a test, ran none, or could not be measured
 * and, for the last two, no later complete run of the same test in the same place made up for it. `gone`
 * and `unproven` are "could not measure", `failed` is a finding. It asks nothing else: a test that the
 * delivery file does not name counts too.
 */
import { createHash } from 'node:crypto';
import { digestsKey, isAfter, passed, problemInTest, verdictOf } from './facts.mjs';
import { isHeld } from './history.mjs';
import { isFinal } from './states.mjs';

/** The states that say that all went well. Nothing enters them against the rule. */
const SUCCESS = Object.freeze({ release: ['live'], task: ['mergeable', 'merged', 'in_release', 'delivered'] });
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

/** The commits that the changes of a task went through, in order: where one stands, and in which change. */
function lineOf(facts) {
  const line = facts.changes.flatMap((c, change) => {
    const open = !c.merged && !c.closed;
    return [...c.heads.map((h) => ({ ...h, change, open, head: true })), ...(c.merged ? [{ ...c.merged, change, open }] : [])];
  }).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  const built = new Map(facts.candidates.map((c) => [digestOf(c.digests), c.commit]));
  const commitOf = (e) => e.commit ?? built.get(e.digests) ?? null;
  const placeOf = (commit) => line.findLastIndex((m) => m.commit === commit);
  return { line, commitOf, placeOf, lastHead: line.findLastIndex((m) => m.head) };
}

/** Whether a pass is about all that the other result was about: the same build, or the same commit or a later one. */
function coverage(kind, facts) {
  if (kind === 'release') { const own = digestOf(facts.digests); return (pass) => pass.digests !== null && pass.digests === own; }
  const { line, commitOf, placeOf, lastHead } = lineOf(facts);
  return (pass, other) => {
    const [mine, theirs] = [commitOf(pass), commitOf(other)];
    if (mine && mine === theirs) return true;
    const [here, there] = [placeOf(mine), placeOf(theirs)];
    if (here < 0) return false;
    // Nobody knows where that commit stands: only the last one is surely not before it.
    if (there < 0) return here >= lastHead;
    // Another change that is still open is not contained in this one.
    return here > there && (line[here].change === line[there].change || !line[there].open);
  };
}

/** The results that the steps of an old record name as holding the release (lib/history.mjs). */
const oldHolds = (steps) => steps.filter(isHeld).flatMap((s) => s.evidence.map((e) => ({ ...e, at: s.at, test: null, environment: e.environment ?? null })));
const saysSo = (hold) => (t) => t.ref === hold.ref && (t.environment ?? null) === hold.environment && t.at <= hold.at && verdictOf(t) === hold.status;

export function problemsIn(kind, facts, kept, steps = []) {
  const there = new Set(kept.length ? facts.tests.map((t) => entryId(entryOf({ tenant: kept[0].tenant, ...kept[0].subject }, t))) : []);
  const present = kept.filter((e) => there.has(entryId(e)));
  const gone = [...kept.filter((e) => !there.has(entryId(e))), ...oldHolds(steps).filter((h) => !facts.tests.some(saysSo(h)))];
  const covers = coverage(kind, facts);
  const madeUp = (e) => present.some((p) => passed(p) && p.test === e.test && p.environment === e.environment && isAfter(p, e) && covers(p, e));
  const open = present.filter((e) => !passed(e) && !madeUp(e));
  const named = (code, list) => list.map(({ test, environment, ref, at }) => ({ code, test, environment, ref, at }))
    .sort((a, b) => (`${a.at} ${a.ref} ${a.test}` < `${b.at} ${b.ref} ${b.test}` ? -1 : 1));
  return [...named('failed', open.filter((e) => e.status === 'fail')), ...named('gone', gone), ...named('unproven', open.filter((e) => e.status !== 'fail'))];
}

/** Which of the new steps may be written. What a task went through before the last one is history, and stays. */
function allowedOf(kind, added, problems) {
  if (!problems.length) return added;
  // Without what is gone nothing can be judged, but a subject may always end without success.
  if (problems.some((p) => p.code === 'gone')) return endedOtherwise(kind, added.at(-1)?.to) ? added : [];
  return added.slice(0, added.findLastIndex((s) => !isSuccess(kind, s.to)) + 1);
}

/**
 * `input` = { kind, id, tenant, facts, kept, steps }: `kept` are the entries of the record, `steps` its
 * steps. Gives back `settled` with
 *   results    the entries to add: they are written whatever the outcome is
 *   problems   what the rule found
 *   added, steps, outcome, reason    changed where the rule forbids what the steps alone would allow
 */
export function standing({ kind, id, tenant, facts, kept, steps }, settled) {
  const known = new Set(kept.map(entryId));
  const results = entriesOf(kind, facts, { tenant: tenant.tenant, kind, id }).filter((e) => !known.has(entryId(e)));
  const found = problemsIn(kind, facts, [...kept, ...results], steps);
  const added = allowedOf(kind, settled.added, found);
  const after = [...steps, ...added];
  const problems = endedOtherwise(kind, after.at(-1)?.to) ? found.filter((p) => p.code === 'gone') : found;
  const out = { ...settled, added, steps: after, results, problems };
  // A record that the facts contradict stays refused, unless what arrived late explains it.
  if (settled.outcome !== 'ok' && !settled.canReconcile) return out;
  const gone = problems.find((p) => p.code === 'gone');
  if (gone) return { ...out, outcome: 'could-not-measure', reason: `${gone.ref} is in the record, and the platform does not give it any more as it was` };
  const unproven = problems.length > 0 && !problems.some((p) => p.code === 'failed');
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
