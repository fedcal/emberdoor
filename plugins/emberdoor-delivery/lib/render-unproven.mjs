/**
 * The words for a live release that cannot be said to hold a change of a task: what is in the way, one cause for each
 * place, and what a person can do about it. Pure functions of what `reconcile --json` prints.
 */
import { TENANT_FILE, WITH_WORDS } from './tenant.mjs';
import { clean } from './text.mjs';
import { REVIEW_SAYS } from './review.mjs';

/** More than these are in the JSON. */
const PLACES = 6;
const COMMITS = 6;
const LONG = 2000;

const short = (commit) => (commit ? clean(commit).slice(0, 12) : 'unknown');
const listed = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);
const some = (list, max) => (list.length > max ? [...list.slice(0, max), `${list.length - max} more`] : list);

/** The commits of one place, each with the task that it belongs to, as far as the record knows. */
function commitsOf(place, unproven, task) {
  const named = place.commits.map((c) => {
    const { task: other, change } = unproven.laterCommits.find((l) => l.commit === c) ?? {};
    return `${short(c)}${other ? ` (${clean(change)} of ${other === task ? 'this task' : clean(other)})` : ''}`;
  });
  return `commit${named.length > 1 ? 's' : ''} ${listed(some(named, COMMITS))}`;
}

function placeLine(place, unproven, task) {
  const { file, lines, is } = place;
  const where = `${clean(file)}${lines ? `, line${lines.to > lines.from ? `s ${lines.from} to ${lines.to}` : ` ${lines.from}`}` : ''}`;
  if (!place.commits.length) return `${where}: not as the change left it, and no commit could be named`;
  const by = commitsOf(place, unproven, task);
  if (is === 'back') return `${where}: again as it was before the change, by ${by}`;
  return is === 'gone' ? `${where}: not there any more, since ${by}` : `${where}: written again by ${by}`;
}

const NO_LINES = {
  clone: 'this clone cannot show it: it needs the whole history, with the commit of the release and every file',
  empty: 'this change altered no file, so nothing can show that it is there',
  absent: 'its merge is not in the history of the release',
};

const LAPSED = {
  commit: (l) => `the confirmation in the delivery file names another commit of release ${clean(l.release)}`,
  'later-commits': () => 'the confirmation in the delivery file names other later commits than the ones that git finds',
  account: (l) => `the confirmation in the delivery file does not count: ${clean(`${l.by.provider} ${l.by.accountId}`)} is not among the approvers of production`,
  nobody: () => 'the confirmation in the delivery file does not count: the file lists nobody under approvers of production, so nobody may confirm',
  ...Object.fromEntries(Object.entries(REVIEW_SAYS).map(([code, text]) => [code, () => `the confirmation in the delivery file does not count: ${text}`])),
  'later-release': (l) => `the confirmation in the delivery file does not count any more: release ${clean(l.release)}, live since, has another commit on the same lines, or one that this clone has not`,
};

function askLine({ canConfirm, blocked, lapsed }) {
  if (blocked === 'approvers' && lapsed?.code !== 'nobody') return 'the delivery file lists nobody under approvers of production, so nobody may confirm';
  if (Object.hasOwn(REVIEW_SAYS, blocked ?? '')) return lapsed?.code === blocked ? null : REVIEW_SAYS[blocked];
  if (blocked === 'results') return 'a result stands against that release too, so what a person says would not be enough';
  if (!canConfirm) return null;
  const entry = canConfirm.laterCommits.length > COMMITS ? 'the fields of unproven.canConfirm in the output of --json' : JSON.stringify(canConfirm).slice(1, -1);
  return `a person who approves production can settle it, in ${TENANT_FILE} on the default branch, with "schema": "${WITH_WORDS}", under confirmations:${entry}, and "meaning" ("still-there", or "replaced" with "replacedBy"), "by", "at" and "reason"`;
}

/** The lines for one task; `at` is when the release went live. */
export function unprovenLines(unproven, task, at) {
  const { release, commit, changes, lapsed } = unproven;
  const lines = changes.flatMap(({ change, cause, places }) => [
    `problem: release ${clean(release)} (commit ${short(commit)}) is live since ${at}, and it cannot be told whether it still holds ${clean(change)} of this task`,
    ...(cause === 'lines' ? some(places.map((x) => placeLine(x, unproven, task)), PLACES) : [NO_LINES[cause]]).map((l) => `  ${l}`),
  ]);
  return [...lines, lapsed && LAPSED[lapsed.code](lapsed), askLine(unproven)].filter(Boolean).map((l) => `      ${clean(l, LONG)}`);
}
