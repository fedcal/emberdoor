/**
 * What takes a yes away, and that the platform lost, written after all that it has now (`gone` of latest-branches.mjs).
 *
 *   again(project, { key, message, author, at })   { ok, commit, tip, main, count, isOther }: one commit after `tip`, where the branch is there
 *             now, or after `main` when there is none. It is on no branch: only `tasks.writes` makes it real. `count` is how many answers it has,
 *             and `isOther` whether the text of the analysis there is another one than the one last seen from here, which is not sent.
 *             When nothing is lost, or nobody can say, it is `{ ok: false, reason, detail }` with the word of `bring`
 *
 * **It never writes a yes**, and it never sends a branch back: which answers these are is in core/tasks/lost-answers.mjs.
 */
import { branchOf, folderOf } from '../../core/tasks/analysis.mjs';
import { no } from './git-own.mjs';

const LAST_NUMBER = 999_999;

/** `bring` of latest-branches.mjs, and `objects` makes the commit. */
export function createAgain({ work, bring, objects }) {
  return async function again(project, { key, message, author, at }) {
    const { state, lost, last, tip, main, isOther } = await bring(project, key);
    work.forget();
    if (state !== 'gone') return no('changed', state);
    // It may be a withdrawal, and nobody can tell: neither is it written, nor are the others as if they were all.
    if (lost.some(({ kind }) => kind !== 'ends') || last + lost.length > LAST_NUMBER) return no('not-allowed', 'not-read');
    const { prefix } = await work.known(project);
    const files = lost.map(({ text }, i) => ({ path: `${prefix}${folderOf(key)}/approvals/${last + i + 1}.json`, text }));
    const made = await objects.commit({ project, branch: branchOf(key), expected: tip, base: main, movesNothing: true, isNew: true, files, message, author, at });
    return made.ok ? { ok: true, commit: made.commit, tip, main, count: files.length, isOther } : made;
  };
}
