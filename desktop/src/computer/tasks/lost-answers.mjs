/**
 * The answers that this computer knows and the platform lost, written after what the platform has now (`gone` of latest-branches.mjs).
 *
 *   again(project, { key, message, author, at })   { ok, commit, tip, main, isWhole, count, isOther }: one commit after `tip`, where the branch is there
 *             now, or after `main` when there is none. It is on no branch: only `tasks.writes` makes it real. `count` is how many answers it has,
 *             and `isOther` whether the analysis there is another one than the one known here, which does not come with them.
 *             With `isWhole` the platform has no analysis left at all: `commit` is where the branch was, for the platform to put it back.
 *             When nothing is lost, or nobody can say, it is `{ ok: false, reason, detail }` with the word of `bring`
 *
 * **A yes that was taken back never comes to stand after its withdrawal.** The answers keep their order, and their numbers only when none is taken
 * and those that are there stand where they did. Otherwise all of them come after the last one there.
 */
import { branchOf, folderOf, LANGUAGES, pathOf } from '../../core/tasks/analysis.mjs';
import { no } from './git-own.mjs';

const LAST_NUMBER = 999_999;
const isSame = (one) => (other) => one.name === other.name && one.text === other.text;

/** `{ name, text }` of each answer to write, or null when there is no number left. */
function placed(known, there) {
  const lost = known.filter(({ text }) => !there.some((one) => one.text === text));
  const isInPlace = known.every((one) => lost.includes(one) || there.some(isSame(one))) && !lost.some(({ name }) => there.some((one) => one.name === name));
  if (isInPlace) return lost;
  const last = Math.max(0, ...there.map(({ number }) => number ?? 0));
  return last + lost.length > LAST_NUMBER ? null : lost.map(({ text }, i) => ({ name: `${last + i + 1}.json`, text }));
}

/** `bring` of latest-branches.mjs, `filesAt(tools, commit, folder)` the answers at a commit, `objects` makes the commit. */
export function createAgain({ work, bring, objects, filesAt }) {
  return async function again(project, { key, message, author, at }) {
    const { state, known, tip, main } = await bring(project, key);
    work.forget();
    if (state !== 'gone') return no('changed', state);
    const { prefix } = await work.known(project);
    const folder = `${prefix}${folderOf(key)}/approvals/`;
    const documentAt = ({ ask }, commit) => ask(['--literal-pathspecs', 'ls-tree', '--full-tree', commit, '--', ...LANGUAGES.map((language) => `${prefix}${pathOf(key, language)}`)]);
    const from = tip ?? main;
    const [mine, theirs, before, now] = await work.git.inOwn(project, (tools) => Promise.all([filesAt(tools, known, folder), filesAt(tools, from, folder), documentAt(tools, known), documentAt(tools, from)]));
    const answers = mine?.filter(({ number }) => number !== null);
    if (!tip && now === '') return { ok: true, commit: known, tip, main, isWhole: true, count: answers?.length ?? 0, isOther: false };
    const files = theirs && answers?.every(({ text }) => text !== null) ? placed(answers, theirs) : null;
    if (!files) return no('not-allowed', 'not-read');
    const made = await objects.commit({ project, branch: branchOf(key), expected: tip, base: main, movesNothing: true, isNew: true, files: files.map(({ name, text }) => ({ path: `${folder}${name}`, text })), message, author, at });
    return made.ok ? { ok: true, commit: made.commit, tip, main, isWhole: false, count: files.length, isOther: before !== now } : made;
  };
}
