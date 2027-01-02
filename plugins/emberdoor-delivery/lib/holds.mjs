/**
 * Whether a release has every merged change of one task, from git and, where git cannot tell, from what a person
 * said. Node standard library only.
 *
 *   holdsFor({ id, facts, files, look, touched, releases, merges, review }) -> holds
 *   holds({ id, at }, { since, first, then, by }) ->
 *     { has: 'yes' | 'no' | 'unknown', missing: [ref of a change], confirmed: null | {...}, why(results) }
 *
 * `since`, `first` and `then` are explained in lib/production.mjs. Git is asked with the commit of the first step of
 * the release. Only the first release is believed when the platform lists the task in it, for what was merged before
 * it was live.
 *
 * `files` are the delivery files whose words count, `by` other ones for one question. A word (lib/confirmations.mjs)
 * answers only for the changes that git cannot judge, and only where each has other work on its lines and git names
 * the commits. So it never stands for a merge that is missing, for a clone that cannot tell, or for a change that was
 * taken back.
 * It stops to count when a later live release has one more commit on those lines. With `then`, for a step that is
 * recorded, that is not asked: the step stays true of its release.
 *
 * `review` is why no words count at all just now (lib/review.mjs), or null.
 *
 * `why(results)` is what to show while the answer is `unknown`: one cause for each place, the later commits and whose
 * they are, and what a person can say. `results`: something stands against the release too, so words are not enough.
 */
import { confirmationIn, saysSomething } from './confirmations.mjs';
import { someoneMayConfirm } from './decisions.mjs';

/** The commit that a release was built from, from the first of its steps. */
export const commitIn = (steps) => steps[0]?.evidence.find((e) => e.kind === 'release')?.commit;
const shownPlace = ({ file, lines, is, commits }) => ({ file, lines, is, commits });

/** The commits of the merged changes that the record holds: { commit -> { task, change } }. */
export const mergesIn = (tasks) => new Map([...tasks].flatMap(([task, steps]) => steps.flatMap((s) => s.evidence)
  .filter((e) => e.kind === 'change' && e.commit).map((e) => [e.commit, { task, change: e.ref }])));

export function holdsFor({ id, facts, files, look, touched, releases, merges, review = null }) {
  const own = new Map(facts.changes.filter((c) => c.merged).map((c) => [c.merged.commit, { task: id, change: c.ref }]));
  const whose = (commit) => ({ commit, task: null, change: null, ...(own.get(commit) ?? merges.get(commit)) });
  const commitOf = (releaseId) => commitIn(releases.stepsOf(releaseId));

  /** What git says of each change that is not proven, and the question that a person can answer; `asked` is null when nobody can. */
  function doubtOf(release, open, ofTask) {
    const commit = commitOf(release.id) ?? null;
    const changes = open.map((c) => ({ change: c.ref, ...touched(commit, c.commit, ofTask) }));
    const laterCommits = [...new Set(changes.flatMap((c) => c.commits))];
    const named = changes.every((c) => c.cause === 'lines' && c.places.every((x) => x.commits.length));
    return { commit, changes, laterCommits, asked: named ? { task: id, release: { id: release.id, commit }, laterCommits } : null };
  }

  /** A later live release with a commit on the lines that the person did not speak about, or that this clone cannot read. */
  function overtakenBy(release, open, ofTask, laterCommits) {
    const moreIn = (r) => open.some(({ commit }) => {
      const { cause } = look(commitOf(r.id), commit, ofTask);
      return cause === 'clone' || (cause === 'lines' && touched(commitOf(r.id), commit, ofTask).commits.some((c) => !laterCommits.includes(c)));
    });
    return releases.liveAfter(release.at).find(moreIn) ?? null;
  }

  function wordFor(release, open, ofTask, { then, by }) {
    const speaking = by.filter((tenant) => saysSomething(tenant, id, release.id));
    const { asked } = speaking.length ? doubtOf(release, open, ofTask) : { asked: null };
    if (!asked) return { entry: null, lapsed: null };
    const found = speaking.map((tenant) => confirmationIn(tenant, asked));
    const good = found.find((f) => f.entry);
    if (!good) return found.at(-1);
    if (review) return { entry: null, lapsed: { code: review, release: release.id, by: good.entry.by } };
    const newer = then ? null : overtakenBy(release, open, ofTask, asked.laterCommits);
    return newer ? { entry: null, lapsed: { code: 'later-release', release: newer.id, by: good.entry.by } } : good;
  }

  return (release, { since = null, first = false, then = false, by = files } = {}) => {
    const merged = facts.changes.filter((c) => c.merged && !(since && c.merged.at <= since) && !(then && c.merged.at > release.at));
    const ofTask = merged.map((c) => c.merged.commit);
    const inTime = (c) => (c.merged.at <= release.at ? 'yes' : 'no');
    const answers = merged.map((c) => ({ ref: c.ref, commit: c.merged.commit, has: first ? inTime(c) : look(commitOf(release.id), c.merged.commit, ofTask).has }));
    const open = answers.filter((a) => a.has !== 'yes');
    const unsure = open.filter((a) => a.has === 'unknown');
    const word = unsure.length ? wordFor(release, unsure, ofTask, { then, by }) : { entry: null, lapsed: null };
    // The words answer for the changes that git cannot judge. One that is not there stays missing.
    const left = word.entry ? open.filter((a) => a.has === 'no') : open;
    const has = left.some((a) => a.has === 'no') ? 'no' : (first || answers.length > 0) && !left.length ? 'yes' : 'unknown';
    if (word.entry && has === 'yes') {
      const { release: { commit }, meaning, replacedBy = null, by: account, at, reason } = word.entry;
      return { has: 'yes', missing: [], confirmed: { release: release.id, commit, meaning, replacedBy, by: account, at, reason }, why: () => null };
    }
    return { has, missing: left.map((a) => a.ref), confirmed: null, why: (results = false) => {
      const { commit, changes, laterCommits, asked } = doubtOf(release, open, ofTask);
      const blocked = !asked ? 'cause' : results ? 'results' : word.lapsed?.code === 'later-release' ? 'later-release' : files.some(someoneMayConfirm) ? review : 'approvers';
      return {
        release: release.id, commit, changes: changes.map(({ change, cause, places }) => ({ change, cause, places: places.map(shownPlace) })),
        laterCommits: laterCommits.map(whose), lapsed: word.lapsed, blocked, canConfirm: blocked ? null : asked,
      };
    } };
  };
}
