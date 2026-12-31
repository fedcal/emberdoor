/**
 * The branches, changes and releases of a GitHub repository for the record: the part `forge` of lib/platform-parts.mjs.
 * Node standard library only. It only reads, and its client can do nothing else: it writes no check on a commit.
 *
 *   create({ tenant, client }) -> { readChanges, readRelease }
 *
 * The engine computes every recorded step again at each run, so the same past has to come out every time. That is why this does not
 * use the present state that lib/adapters/github-reader.mjs shows: it reads each push and each event, with the time that the platform
 * gives. What it cannot read whole is `could-not-measure`, and never a shorter history.
 *
 * NOT KNOWN from GitHub, and never guessed:
 *   - that the default branch has moved on since the checks ran. The rule "Require branches to be up to date before merging" of the
 *     platform holds that
 *   - a link between an item and a change that was made by hand and not with a word in the change, and an earlier target of a change
 *   - which release replaced another one: `successors` is empty, so an old release that went nowhere stays at `cut`
 */
import { isReleaseId } from '../ids.mjs';
import { changeOf, isCommit, isObject, isTime, releaseOf } from './github-facts.mjs';
import { commitBefore, headsOf, mentionsIn } from './github-history.mjs';
import { answered, createAsk, itemsAreHere, questionsOf, unknown } from './github-ask.mjs';

export { BASE_URL, PUBLIC_HOST, headers, isCredential } from './github.mjs';
export const READ_ONLY = true;

const PAGE = 100;
const MOST = Object.freeze({ changes: 20, heads: 25 });
const NOT_FOUND = Object.freeze({ status: 'not-found' });
const shape = () => unknown('answer-shape');

function changesPart(ask, { repository, defaultBranch = 'main' }) {
  const { issue: issueWith, events: eventsOf } = questionsOf(ask);

  /** The first commit of a branch whose creation is not listed. It counts only when it was made before the change was opened. */
  async function creationOf(change, pushes) {
    const commit = commitBefore(change, pushes, PAGE);
    if (!commit) return [];
    const made = (await ask.one('task.read', `/git/commits/${commit}`))?.committer?.date;
    if (!isTime(made)) shape();
    return made <= change.createdAt ? [{ id: 1, before: '', after: commit, timestamp: made }] : [];
  }

  async function headsIn(change) {
    // The pushes of a fork are in another repository. A change of one counts only when it is merged, with the commit it had then.
    if (!change.own) return [{ commit: change.head, at: change.createdAt }];
    const pushes = await ask.one('task.read', `/activity?ref=${encodeURIComponent(`refs/heads/${change.branch}`)}&direction=desc&per_page=${PAGE}`);
    if (!Array.isArray(pushes)) shape();
    const heads = headsOf(change, [...await creationOf(change, pushes), ...pushes]);
    return heads && heads.length <= MOST.heads ? heads : unknown('pushes-not-shown', { change: change.number });
  }

  /** The changes that count for the item, the oldest first. The platform lists on the item each one that speaks of it. */
  async function changesOf(key) {
    const numbers = mentionsIn(await eventsOf(key), repository) ?? shape();
    if (numbers.length > MOST.changes) unknown('facts-not-whole', { what: `changes that speak of item ${key}` });
    const read = [];
    for (const n of numbers) read.push(changeOf(await ask.one('task.read', `/pulls/${n}`), repository) ?? shape());
    return read.filter((c) => c.counts && c.closes.includes(key)).sort((a, b) => a.number - b.number);
  }

  const branchOf = (change) => ({ at: change.createdAt, ref: /^[A-Za-z0-9][A-Za-z0-9._/-]{0,199}$/.test(change.branch) ? `branch/${change.branch}` : `change/${change.number}` });

  return async (key) => {
    const issue = await issueWith(key);
    if (!issue) return NOT_FOUND;
    const found = await changesOf(key);
    const changes = [];
    // A merge into any other branch is not the merge of the task: such a change says only that the work has begun.
    for (const change of found.filter((c) => c.target === defaultBranch)) {
      changes.push({ at: change.createdAt, ref: `change/${change.number}`, heads: await headsIn(change), bases: [], merged: change.merged, closed: change.closed });
    }
    return { status: 'ok', id: String(issue.number), branches: found.map(branchOf), changes };
  };
}

function releasePart(ask, { repository }) {
  /** The commit of a tag, through an annotated tag when there is one, and its tree. */
  async function commitOf(tag) {
    let object = (await ask.one('release.read', `/git/ref/tags/${encodeURIComponent(tag)}`))?.object;
    if (object?.type === 'tag' && isCommit(object.sha)) object = (await ask.one('release.read', `/git/tags/${object.sha}`))?.object;
    if (object?.type !== 'commit' || !isCommit(object.sha)) shape();
    const tree = (await ask.one('release.read', `/git/commits/${object.sha}`))?.tree?.sha;
    return { commit: object.sha, tree: isCommit(tree) ? tree : shape() };
  }

  /** The commits that a release adds to the one before it, or all that it has when it is the first. */
  async function commitsIn(id, commit, publishedAt) {
    const what = `commits of release ${id}`;
    const all = (await ask.list('release.read', '/releases', 'releases')).map(releaseOf).filter(Boolean);
    const before = all.filter((r) => r.publishedAt < publishedAt).sort((a, b) => (a.publishedAt < b.publishedAt ? -1 : 1)).at(-1);
    if (!before) return ask.list('release.read', `/commits?sha=${commit}`, what);
    let total = null;
    const commits = await ask.list('release.read', `/compare/${encodeURIComponent(before.id)}...${encodeURIComponent(id)}`, what, { pick: (d) => { total = d.total_commits; return d.commits; } });
    return commits.length === total ? commits : unknown('facts-not-whole', { what });
  }

  /** The items that the merged changes among these commits say they close. */
  async function itemsIn(commits) {
    if (!commits.length) return [];
    const dates = commits.map((c) => (isCommit(c?.sha) && isTime(c.commit?.committer?.date) ? c.commit.committer.date : shape())).sort();
    // A change was touched last when it was merged or later, and its merge is not older than the commit that it made.
    const until = (found) => typeof found.at(-1)?.updated_at === 'string' && found.at(-1).updated_at < dates[0];
    const changes = (await ask.list('release.read', '/pulls?state=closed&sort=updated&direction=desc', 'merged changes', { pages: 5, until })).map((x) => changeOf(x, repository) ?? shape());
    const held = new Set(commits.map((c) => c.sha));
    return [...new Set(changes.filter((c) => c.merged && held.has(c.merged.commit)).flatMap((c) => c.closes))].sort((a, b) => a - b);
  }

  return async (id) => {
    const given = isReleaseId(id) ? await ask.one('release.read', `/releases/tags/${encodeURIComponent(id)}`, { absent: true }) : null;
    if (!given || (isObject(given) && given.draft === true)) return NOT_FOUND;
    const { id: tag, publishedAt } = releaseOf(given) ?? shape();
    if (tag !== id) unknown('answer-about-another', { asked: `release ${id}` });
    const { commit, tree } = await commitOf(tag);
    const items = await itemsIn(await commitsIn(tag, commit, publishedAt));
    return { status: 'ok', facts: { id: tag, commit, tree, items, at: publishedAt, ref: `release/${tag}`, successors: [] } };
  };
}

export function create({ tenant, client }) {
  const ask = createAsk({ repository: tenant.forge.repository, client });
  const here = (read) => answered((id) => { itemsAreHere(tenant); return read(id); });
  return { readChanges: here(changesPart(ask, tenant.forge)), readRelease: here(releasePart(ask, tenant.forge)) };
}
