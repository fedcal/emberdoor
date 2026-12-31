/**
 * The short path of a hotfix, and what the next release owes it (REQ-DELIV-048). Node standard library only.
 *
 *   liveAt(releases, time, except)   -> id | null    which release ran in production at that time, by the steps of the record
 *   hotfixPart(input)                -> { hotfix, from, checks: [check] }     from: the release that a hotfix starts from
 *
 * input = { release, tasks, live: null | { id, facts, reason }, production, line: { commits, complete }, git, look }
 *   live   the release that ran before this one. The record only says which one to ask for: `facts` are the platform's
 *   line   the commits that the default branch itself went through
 *
 * A name is not enough to skip development, because anybody may give a branch any name. A release is a hotfix only when all
 * of this holds: every item was worked on in a branch `hotfix/...`; its commit has the running commit in its history; and it is
 * not a commit of the default branch. And between the two there is nothing else that is unreleased: a commit that the default
 * branch went through, or work that came in from a branch of another item, is named and refuses the release, because it would
 * reach production without development. Work that somebody wrote again, or copied, in the hotfix's own branch cannot be told
 * apart from the fix: it is in the change that is reviewed. Receipt, tests, acceptance and approval are asked like of any other.
 *
 * After it, the running version holds work that the default branch may not have. So the next normal release is refused until
 * git finds the change of every hotfix item in it: without that, a release would quietly bring the fault back.
 */
import { lastOf, sameDigests } from './facts.mjs';
import { counting } from './history.mjs';

export const HOTFIX = 'hotfix/';
const NAMED = 5;
const PREFIX = `branch/${HOTFIX}`;
const check = (id, status, reason = null, ref = null) => ({ id, status, reason, ref });

export function liveAt(releases, time, except = null) {
  const running = [...releases].filter(([id]) => id !== except).map(([id, steps]) => ({ id, step: counting(steps).filter((s) => s.at <= time).at(-1) }));
  return running.filter((r) => r.step?.to === 'live').reduce((last, r) => (!last || r.step.at >= last.step.at ? r : last), null)?.id ?? null;
}

/** The platform's own word that this release runs in production: it was seen there, with its own digests. */
export function seenLive(facts, production) {
  return sameDigests(lastOf(facts?.observations ?? [], (o) => o.environment === production)?.digests, facts?.digests);
}

/** Whether `older` is in the history of `newer`: true, false, or null when this clone cannot tell. */
function holds(git, older, newer) {
  const { status } = git(['merge-base', '--is-ancestor', older, newer]);
  return status === 0 ? true : status === 1 ? false : null;
}

/**
 * The commits between the running one and the release that are not the work of its items: null when this clone cannot tell.
 * An item's own work is the line of its change since the running commit. A merge on the release's own line only joins items.
 */
function broughtAlong({ release, tasks, live, line, git }) {
  const walk = (...args) => { const r = git(['rev-list', ...args, `^${live.facts.commit}`]); return r.status === 0 ? String(r.out).split('\n').filter(Boolean) : null; };
  const heads = release.items.flatMap((id) => (tasks.get(id)?.changes ?? []).flatMap((c) => c.heads.map((h) => h.commit)));
  const [all, joins] = [walk(release.commit), walk('--first-parent', '--merges', release.commit)];
  // A head that a later push replaced may be gone from this clone. Without it a commit is named, never let through.
  const own = new Set([...(joins ?? []), ...heads.flatMap((h) => walk('--first-parent', h) ?? [])]);
  return all && joins ? all.filter((c) => line.commits.includes(c) || !own.has(c)) : null;
}
const listed = (commits) => `${commits.slice(0, NAMED).map((c) => c.slice(0, 12)).join(', ')}${commits.length > NAMED ? ` and ${commits.length - NAMED} more` : ''}`;

/** What the next release owes to the hotfix that runs now: each of its changes, merged and still there. */
function owed({ release, tasks, live, look }) {
  return live.facts.items.map((id) => {
    const changes = (tasks.get(id)?.changes ?? []).filter((c) => !(c.closed && !c.merged));
    if (!tasks.get(id)) return check(`hotfix:${id}`, 'could-not-measure', `the item ${id} of the hotfix ${live.id} could not be read`);
    if (!changes.length || changes.some((c) => !c.merged)) return check(`hotfix:${id}`, 'fail', `the hotfix ${id} runs in production and was never merged into the default branch: this release would bring the fault back`);
    const merged = changes.map((c) => c.merged.commit);
    const found = merged.map((commit) => look(release.commit, commit, merged).has);
    if (found.includes('no')) return check(`hotfix:${id}`, 'fail', `the hotfix ${id} runs in production and is not in this release: it would bring the fault back`);
    return found.includes('unknown') ? check(`hotfix:${id}`, 'could-not-measure', `git cannot tell whether the hotfix ${id} is whole in this release`) : check(`hotfix:${id}`, 'pass');
  });
}

export function hotfixPart(input) {
  const { release, tasks, live, production, line, git } = input;
  if (!live) return { hotfix: false, checks: [] };
  if (!live.facts) return { hotfix: false, checks: [check('running-release', 'could-not-measure', `the release ${live.id} that runs now could not be read: ${live.reason ?? 'nobody asked for it'}`)] };
  if (!seenLive(live.facts, production)) return { hotfix: false, checks: [check('running-release', 'could-not-measure', `the record says that ${live.id} runs in production, and the platform does not show its digests there`)] };
  const onMain = (commit) => line.commits.includes(commit);
  const named = release.items.length > 0 && release.items.every((id) => tasks.get(id)?.branches.some((b) => b.ref.startsWith(PREFIX)));
  if (named && !onMain(release.commit)) {
    const from = release.commit === live.facts.commit ? false : holds(git, live.facts.commit, release.commit);
    const more = from ? broughtAlong(input) : [];
    if (more === null) return { hotfix: false, checks: [check('development', 'could-not-measure', 'this clone cannot list what the hotfix brings: fetch its whole history')] };
    if (more.length) return { hotfix: false, checks: [check('development', 'fail', `a hotfix may bring only its own fix, and this one also brings ${more.length} commit(s) that are not released and did not go through development: ${listed(more)}. Start the branch again with \`emberdoor delivery hotfix\`, or merge it and release it in the normal way`)] };
    if (from) return { hotfix: true, from: live.id, checks: [check('development', 'pass', `skipped: a hotfix that starts from the commit of ${live.id}, which runs in production`, `release/${live.id}`)] };
    if (from === null) return { hotfix: false, checks: [check('development', 'could-not-measure', 'this clone cannot tell whether the hotfix starts from the running commit: fetch it')] };
  }
  if (onMain(live.facts.commit)) return { hotfix: false, checks: [] };
  if (!line.complete) return { hotfix: false, checks: [check('running-release', 'could-not-measure', 'this clone does not hold the whole history of the default branch')] };
  return { hotfix: false, checks: owed(input) };
}
