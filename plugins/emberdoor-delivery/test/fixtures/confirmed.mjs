/**
 * A task whose lines another task wrote again, and what a person says about it in the delivery file.
 *
 *   storyOn(p, n, how)   one task of its own on the platform, with commits and releases of its own:
 *     { id, r(k), commits, first(edit), newer(k, commit, edit), entry(edit), entryFor(k, commit, laterCommits, edit), facts }
 *   say(p, ...entries)   the delivery file of the default branch then holds these confirmations, and no other
 *
 * The release r(1) carries the task. The later ones do not list it: only git can say what they hold.
 */
import { git } from './platform.mjs';
import { at, person, releaseFacts } from './history.mjs';
import { CHANGE, newerFacts, shifted, sourceClone, taskOf, withLines } from './newer-release.mjs';
import { resultOf } from './results-table.mjs';

export const APPROVER = person('1002');
export const inProduction = (minute, more) => resultOf('release', minute, { kind: 'verify', environment: 'production', ...more });
export const RED = (f) => { f.tests.push(inProduction(200, { status: 'fail' })); };

/** The commits of one story: a merge, and what others built on it. Each story starts from a commit of its own. */
function commitsOf(remote, n) {
  const { on, write, run } = sourceClone(remote);
  on(`s${n}`, 'origin/main');
  const start = write({ 'order.txt': withLines({}), 'price.txt': `${n}\n` });
  on(`s${n}-change`, start);
  const head = write({ 'order.txt': withLines(CHANGE) });
  on(`s${n}`, start);
  run('merge', '-q', '--no-ff', '-m', 'merge', `s${n}-change`);
  const merge = run('rev-parse', 'HEAD');
  const lines = { ...CHANGE, 5: 'the change, written again' };
  const rewritten = write({ 'order.txt': withLines(lines) });
  const aside = write({ 'price.txt': `${n}, and more\n` });
  const again = write({ 'order.txt': withLines({ ...lines, 5: 'and once more' }) });
  on(`s${n}-back`, rewritten);
  const back = write({ 'order.txt': withLines({}) });
  on(`s${n}-other`, start);
  const other = write({ 'price.txt': 'another line of work\n' });
  // A second change of the task itself, on the line that the other work wrote.
  on(`s${n}-second`, rewritten);
  const second = write({ 'order.txt': withLines({ ...lines, 5: 'by the task itself' }), 'second.txt': 'x\n' });
  run('push', '-q', 'origin', ...['', '-back', '-other', '-second'].map((x) => `s${n}${x}`));
  return { head, merge, rewritten, aside, again, back, other, second };
}

export function storyOn(p, n) {
  const id = `ORD-${8000 + n}`;
  const r = (k) => `r-${8000 + n}-${k}`;
  const commits = commitsOf(p.remote, n);
  const entryFor = (k, commit, laterCommits, edit = () => {}) => {
    const e = { task: id, release: { id: r(k), commit }, laterCommits, meaning: 'still-there', by: APPROVER, at: at(400), reason: 'The order is still sent as before' };
    edit(e);
    return e;
  };
  return {
    id, r, commits, entryFor,
    facts: { ...taskOf(commits), id },
    first: (edit) => ({ release: r(1), facts: { ...releaseFacts(edit), id: r(1), ref: `release/${r(1)}`, items: [id], commit: commits.merge } }),
    newer: (k, commit, edit) => ({ release: r(k), facts: shifted(newerFacts({ id: r(k), commit, edit }), (k - 2) * 200) }),
    entry: (edit) => entryFor(2, commits.rewritten, [commits.rewritten], edit),
  };
}

export const say = (p, ...entries) => p.changeTenant((t) => { t.schema = 'tenant.v2'; t.confirmations = entries; });

/** The same words where they do not count: on a branch that nobody merged, and in the files of the clone. */
export function sayElsewhere(p, root, entry, write) {
  const text = JSON.parse(git(p.remote, ['show', 'main:.emberdoor/delivery.json']));
  write(JSON.stringify({ ...text, confirmations: [entry] }));
  git(root, ['checkout', '-q', '-b', `proposal-${entry.task}`]);
  git(root, ['commit', '-q', '-a', '-m', 'proposal']);
  git(root, ['push', '-q', 'origin', 'HEAD']);
}
