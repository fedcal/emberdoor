/**
 * What a candidate is bound to: its source tree, and the receipt of its commit (REQ-DELIV-036, -038).
 * Node standard library only. Every answer is { status, reason, ref?, at? } with pass, fail or could-not-measure.
 *
 *   createCandidates({ git, root, kernel, evidence, main }) ->
 *     treeOf(commit)              the source tree of a commit, or null when this clone has not the commit
 *     keeps(candidate, commit)    may the digests of the candidate be used for `commit`? Only for the same source tree
 *     receipt(candidate, time)    the receipt of its commit, or the one carried over from before an update from main
 *
 * A merge makes a new commit, so a rule on commits would force a second build. A digest belongs to the TREE it was built
 * from: a squash, a merge commit and a rebase of a branch that was up to date all give the tree that was tested.
 *
 * CARRIED OVER. When the branch was only brought up to date, nobody has to test by hand again what they tested: git
 * repeats the merge of the receipt's commit with the main branch, and the receipt counts when that gives, without a
 * conflict, exactly the tree of the candidate. Anything that a person changed on the way gives another tree. The main side
 * has to be a commit of the main branch itself: with a commit of the branch there, work that no receipt covers would
 * count as covered. For that reason nothing is carried over to a commit that IS on the line of the main branch (a merge
 * by fast-forward): from there on, git cannot tell the two sides apart. CI has to have tested the new commit all the same.
 */
import { DONE, evidenceRef } from './receipt-evidence.mjs';

const MAX_COMMITS = 200;
const said = (status, reason, more = {}) => ({ status, reason, ...more });
const lines = (r) => r.out.toString('latin1').split('\n').filter(Boolean);

/** Whether an entry of the record may open anything. A hand can have written it, so nothing about it is taken for granted. */
function judge(entry, tree) {
  if (entry.uncommittedFiles) return `the receipt was made with ${entry.uncommittedFiles} uncommitted files`;
  if (!DONE.includes(entry.state)) return `the receipt is only ${entry.state}`;
  if (entry.acceptance?.unmet.length) return 'the receipt names an acceptance criterion that is not met';
  if (!entry.commands.some((c) => c.result === 'pass' && c.afterLastEdit)) return 'the receipt names no command that passed after the last edit';
  return entry.tree === tree ? null : 'the receipt names another source tree than its commit has';
}

export function createCandidates({ git, root, kernel, evidence = new Map(), main = () => null }) {
  const trees = new Map();
  const treeOf = (commit) => {
    if (!trees.has(commit)) {
      const r = git(['rev-parse', '--verify', '--quiet', '--end-of-options', `${commit}^{tree}`]);
      trees.set(commit, r.ok ? lines(r)[0] : null);
    }
    return trees.get(commit);
  };

  function keeps(candidate, commit) {
    const tree = treeOf(commit);
    if (!tree) return said('could-not-measure', 'this clone does not hold the commit: fetch it');
    return tree === candidate.tree ? said('pass', null, { tree })
      : said('fail', `the source tree of ${commit.slice(0, 12)} is not the one that was built and tested`, { tree });
  }

  /** A merge program that the project names would be started by git, so nothing is merged then. */
  const mayMerge = () => !kernel.namedByProject(root, kernel.MERGE_PROGRAMS);

  /**
   * The newest commit of the main branch that this commit was brought up to: { side }, null inside when there is none.
   * Only that one: against an older one, a conflict that a person solved by keeping their own lines would not show.
   */
  function mainSide(commit) {
    const line = main();
    if (!line?.commits.length) return null;
    if (line.commits.includes(commit)) return { side: null };
    const r = git(['rev-list', '--parents', `--max-count=${MAX_COMMITS}`, commit]);
    if (!r.ok) return null;
    const parents = new Set(lines(r).flatMap((l) => l.split(' ').slice(1)));
    return { side: line.commits.find((c) => parents.has(c)) ?? null };
  }

  function carried(candidate, time) {
    const older = [...evidence.values()].filter((e) => e.publishedAt <= time && !judge(e, treeOf(e.commit)));
    if (!older.length) return null;
    const found = mainSide(candidate.commit);
    if (!found) return said('could-not-measure', 'this clone cannot show the history of the main branch and of this commit');
    if (!found.side) return null;
    if (!mayMerge()) return said('could-not-measure', 'the git settings of this repository name a merge program, so no merge was repeated');
    for (const entry of older) {
      // git 2.38 and later. It writes objects and no branch, and touches no file. Exit 1 is a conflict.
      const r = git(['merge-tree', '--write-tree', '--no-messages', entry.commit, found.side]);
      if (r.ok && lines(r)[0] === candidate.tree) return said('pass', `carried over from ${entry.commit.slice(0, 12)}`, { ref: evidenceRef(entry), at: entry.publishedAt, carriedFrom: entry.commit });
      if (!r.ok && r.status !== 1) return said('could-not-measure', 'git could not repeat the merge of the main branch: version 2.38 or later is needed');
    }
    return null;
  }

  function receipt(candidate, time = '9999') {
    const tree = treeOf(candidate.commit);
    if (!tree) return said('could-not-measure', 'this clone does not hold the commit of the candidate: fetch it');
    if (tree !== candidate.tree) return said('fail', 'the candidate names another source tree than its commit has');
    const own = evidence.get(candidate.commit);
    if (own && own.publishedAt <= time) {
      const why = judge(own, tree);
      return why ? said('fail', why, { ref: evidenceRef(own) }) : said('pass', null, { ref: evidenceRef(own), at: own.publishedAt });
    }
    return carried(candidate, time) ?? said('fail', `no receipt for commit ${candidate.commit.slice(0, 12)}, and none could be carried over to it`);
  }

  return { treeOf, keeps, receipt };
}
