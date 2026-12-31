/**
 * What a hotfix brings to production besides its own fix (REQ-DELIV-048). Node standard library only.
 *
 *   broughtAlong({ git, release, live, line, own, landed, fresh, heads }) -> null | [{ commit, on }]
 *     release, live   the commit of the hotfix and the one that runs in production
 *     line            the commits that the default branch itself went through, the newest first
 *     own             names of the branches of the items: hotfix/ORD-150
 *     landed          the commits that merged the items' changes into the default branch, when that happened
 *     heads           the commits that the changes of the items ever ended in
 *     fresh           is this the first time that it is asked, or is it a step of the record again?
 *   null: this clone cannot tell. `on` is the branch that has the commit too, or null when no branch known here has it.
 *
 * ONE RULE. Between the two commits there may be none that is reachable from the default branch, or from any other branch that this clone
 * knows, on whatever parent line it came: by its id, or by its content (`git patch-id`), also when a whole branch was put into one commit.
 * And a commit that a merge brought in, and that is not on the line of the items' own changes, is somebody else's even when its branch is gone.
 *
 * What came out of the hotfix itself is not other work. So the walk of a branch stops at the released commit, and goes past the merge of
 * the hotfix on the side of the default branch only. A branch that begins in the middle of the hotfix cannot be told apart from
 * one that was put into it, and is refused.
 *
 * What stays unseen: work that was never on another branch known here, and work that a person wrote again by hand.
 *
 * `fresh: false`: a branch that somebody made after the step was written says nothing about that step, and git keeps no date that can
 * be trusted. So a recorded step is asked only what cannot change: the default branch's own line, and the line of the items' changes.
 * `promote` always asks everything again before anything is deployed.
 */
import { HERE } from './diff.mjs';
import { RECORD_BRANCH } from './record-git.mjs';

const lines = (r) => (r.ok ? r.out.toString('latin1').split('\n').filter(Boolean) : null);
const PATCH = ['diff-tree', '--stdin', '-p', '--no-ext-diff', '--no-textconv', '--full-index', '--no-renames'];
const LOCAL = 'refs/heads/';
const REMOTE = 'refs/remotes/';

/** The name of a branch without the remote that it was read from. */
const plain = (ref) => (ref.startsWith(LOCAL) ? ref.slice(LOCAL.length) : ref.slice(REMOTE.length).split('/').slice(1).join('/'));

/** Every branch that this clone knows, but the record, the ones of the items, and the default one, which `line` is: [{ name, tip }]. */
function branchesHere(git, { line, own }) {
  const refs = lines(git(['for-each-ref', '--format=%(objectname) %(symref) %(refname)', LOCAL, REMOTE], HERE));
  if (!refs) return null;
  const all = refs.map((l) => { const [tip, symbolic, ...name] = l.split(' '); return { tip, symbolic, name: plain(name.join(' ')) }; });
  const others = all.filter((b) => !b.symbolic && b.name !== RECORD_BRANCH && !own.includes(b.name)).map(({ name, tip }) => ({ name, tip }));
  return [{ name: 'the default branch', tip: line[0] }, ...others];
}

/** Commit to parents, for everything that the tips reach and the running commit does not. */
function graphOf(git, tips, live) {
  const found = lines(git(['rev-list', '--parents', '--stdin'], { ...HERE, input: `${tips.join('\n')}\n^${live}\n` }));
  return found && new Map(found.map((l) => { const [id, ...parents] = l.split(' '); return [id, parents]; }));
}

/** What a branch has on its own. `whole` is false when the hotfix is in it: then its content as one is the hotfix's too. */
function walk(graph, tip, { release, landed }) {
  const seen = new Set();
  let whole = true;
  for (const left = [tip]; left.length;) {
    const id = left.pop();
    if (id === release) whole = false;
    if (id === release || seen.has(id) || !graph.has(id)) continue;
    const isMerge = landed.includes(id);
    if (isMerge) whole = false;
    seen.add(id);
    left.push(...(isMerge ? graph.get(id).slice(0, 1) : graph.get(id)));
  }
  for (const id of landed) seen.delete(id);
  return { ids: [...seen], whole };
}

/** The content of changes as [[patch id, commit]]. `pairs` are lines for git: a commit, or a commit and the one to compare it with. */
function patches(git, pairs) {
  if (!pairs.length) return [];
  const diff = git(PATCH, { ...HERE, input: `${pairs.join('\n')}\n` });
  const ids = diff.ok ? lines(git(['patch-id', '--stable'], { ...HERE, input: diff.out })) : null;
  return ids && ids.map((l) => l.split(' '));
}

/** The commits that a merge brought in, and that are not on the line of the changes of the items. */
function notOwn(git, graph, { release, live, heads }) {
  const firsts = (...args) => lines(git(['rev-list', '--first-parent', ...args, `^${live}`], HERE)) ?? [];
  // A head that a later push replaced may be gone from this clone. Without it a commit is named, never let through.
  const own = new Set([...firsts('--merges', release), ...heads.flatMap((h) => firsts(h))]);
  return [...graph.keys()].filter((id) => !own.has(id));
}

/** The commits of the range that a branch has as well, by their content. */
function sameContent(git, range, others, live) {
  const mine = patches(git, range);
  const theirs = patches(git, [...new Set(others.flatMap((b) => b.ids))]);
  const bases = others.filter((b) => b.whole && b.ids.length).map((b) => ({ ...b, base: lines(git(['merge-base', live, b.tip], HERE))?.[0] ?? null }));
  const whole = patches(git, bases.filter((b) => b.base).map((b) => `${b.tip} ${b.base}`));
  if (!mine || !theirs || !whole || bases.some((b) => !b.base)) return null;
  const nameOf = (id) => others.find((b) => b.ids.includes(id))?.name;
  const known = new Map([...theirs.map(([patch, id]) => [patch, nameOf(id)]), ...whole.map(([patch, tip]) => [patch, bases.find((b) => b.tip === tip).name])]);
  return mine.filter(([patch]) => known.has(patch)).map(([patch, commit]) => ({ commit, on: known.get(patch) }));
}

export function broughtAlong(input) {
  const { git, release, live, line, fresh } = input;
  const graph = graphOf(git, [release], live);
  if (!graph) return null;
  const range = [...graph.keys()];
  const found = new Map([...notOwn(git, graph, input).map((id) => [id, null]), ...range.filter((id) => line.includes(id)).map((id) => [id, 'the default branch'])]);
  if (fresh) {
    const branches = branchesHere(git, input);
    const all = branches && graphOf(git, branches.map((b) => b.tip), live);
    if (!all) return null;
    const others = branches.map((b) => ({ ...b, ...walk(all, b.tip, input) }));
    const same = sameContent(git, range, others, live);
    if (!same) return null;
    for (const { commit, on } of same) found.set(commit, on);
    for (const { name, ids } of others) for (const id of ids) if (graph.has(id) && !found.get(id)) found.set(id, name);
  }
  return range.filter((id) => found.has(id)).map((commit) => ({ commit, on: found.get(commit) }));
}
