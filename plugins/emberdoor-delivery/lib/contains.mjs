/**
 * Whether a commit still holds a merged change, from git alone. Node standard library only.
 *
 *   createContains(git) -> contains(commit, merged, ofTask) -> 'yes' | 'no' | 'unknown'
 *   createLook(git)     -> look(commit, merged, ofTask)     -> { has, cause, files }   the same, with why it is not a yes
 *                          look.expect(questions)           what will be asked too: one visit to git answers them all
 *
 * `merged` is the commit that the merge of the change made, and `ofTask` the ones of all the changes of the same
 * task. That the merge is an ancestor is not enough: after a revert it still is. So one rule asks for everything
 * that the change did to a file, its name, its mode and each place of its content (lib/places.mjs):
 *   yes      the merge is in the history of `commit`, and all of it stands as the change left it
 *   no       the merge is not in its history, or all of it is again what it was before the change
 *   unknown  neither is proven, or this clone has not the commits
 * A line that the change took out counts as back when it is there again at its place. Elsewhere in the file nobody looks.
 *
 * Only another merged change of the same task may write on the lines of this one: it is asked for on its own.
 * What somebody else wrote there can be a repair, or a revert with other work on top, and nobody can tell.
 *
 * `cause` is one of: null (it is a yes), 'clone' (this clone cannot show it), 'absent' (the merge is not in the
 * history), 'empty' (the change altered no file), 'lines' (`files` says where it does not stand as it was left:
 * [{ change, parts: [{ what, is, place }] }], where `what` is name, mode, content or gone, and lib/touched.mjs says
 * which commits did it).
 *
 * Nothing is fetched, so a clone that left files out (`git clone --filter`) always gets `unknown`. A change that
 * was brought to another branch as a copy is a different commit, so it is not recognised. When a merge puts several
 * commits on the branch without a commit of its own, only the last one is looked at. A change of no file proves nothing.
 */
import { openCommits } from './commits.mjs';
import { NOTHING, isThere } from './diff.mjs';
import { WHOLE_FILE, placeNow } from './places.mjs';
import { shallowAt } from './record-git.mjs';

const COMMIT = /^[a-f0-9]{40,64}$/;
const isFile = ({ mode }) => mode.startsWith('100');
const isSame = (a, b) => a.mode === b.mode && a.id === b.id;

/** The files of one later commit, against the ones that the merge left: by name, and where a file went that has no more its name. */
function filesAt(ask, merged, commit) {
  const followed = ask.changed(merged, commit);
  if (!followed) return null;
  // A file that went to another name is, name by name, one that is gone and one that is new.
  const moved = followed.filter((c) => c.from !== c.to);
  const byName = new Map([...moved.map((c) => [c.from, NOTHING]), ...followed.map((c) => [c.to, c.after])]);
  const went = new Map(moved.map((c) => [c.from, c.after]));
  return { named: (name, left) => byName.get(name) ?? left, went: (name) => went.get(name) ?? null };
}

/** What the file of a change is at a later commit: { file, name } where `name` is 'held', 'back' or 'unknown'. */
function fileAt(files, { from, to, before, after }) {
  const now = files.named(to, after);
  if (from !== to) {
    const old = files.named(from, NOTHING);
    if (isThere(now) === isThere(old)) return { file: null, name: 'unknown' };
    return isThere(now) ? { file: now, name: 'held' } : { file: old, name: 'back' };
  }
  if (isThere(now) || !isThere(after)) return { file: now, name: 'held' };
  const moved = files.went(to);
  return { file: moved, name: moved ? 'held' : isThere(before) ? 'unknown' : 'back' };
}

const oneOf = (now, { before, after }) => (now === after ? 'held' : now === before ? 'back' : 'unknown');
const content = (is, place = null) => ({ what: 'content', is, place });

/** Each place that the change wrote in the content of a file, at the last one of `stops`. */
function contentNow(ask, { before, after }, stops) {
  const now = stops.at(-1).file;
  if (now.id === after.id) return [content('held')];
  const isNew = !isThere(before);
  const readable = [...(isNew ? [] : [before]), after, ...stops.map((s) => s.file)].every((f) => f && isFile(f));
  const places = !readable ? null : isNew ? [WHOLE_FILE] : ask.hunks(before.id, after.id);
  if (now.id === before.id) return (places ?? [null]).map((p) => content('back', p));
  if (!readable) return [content('unknown')];
  const segments = stops.map(({ file, own }, i) => ({ own, hunks: ask.hunks(i ? stops[i - 1].file.id : after.id, file.id) }));
  const sinceBefore = isNew ? null : ask.hunks(before.id, now.id);
  if (!places || (!isNew && !sinceBefore) || segments.some((s) => !s.hunks)) return [content('unknown')];
  return places.map((p) => content(placeNow(p, segments, sinceBefore), p));
}

/** Everything that the change did to one file, each as 'held', 'back' or 'unknown'. `sinceStart` is where the files of before the change went. */
function changeNow(ask, change, stops, sinceStart) {
  const { before, after, from, to } = change;
  const at = stops.map(({ files, own }) => ({ ...fileAt(files, change), own }));
  const { file, name } = at.at(-1);
  if (!file) return [{ what: 'gone', is: name, place: null }];
  if (!isThere(after)) {
    // The file that the change removed: it can also be there again under another name.
    if (!isThere(file)) return [{ what: 'name', is: sinceStart.has(from) ? 'unknown' : 'held', place: null }];
    return [{ what: 'name', is: isSame(file, before) ? 'back' : 'unknown', place: null }];
  }
  return [
    ...(from !== to ? [{ what: 'name', is: name, place: null }] : []),
    ...(before.mode !== after.mode ? [{ what: 'mode', is: oneOf(file.mode, { before: before.mode, after: after.mode }), place: null }] : []),
    ...(before.id !== after.id ? contentNow(ask, change, at) : []),
  ];
}

/** The other changes of the task between the merge and the commit, each with the state right before it, the oldest first. */
function ownBetween({ isIn, parentOf }, merged, commit, others) {
  const found = others.map((c) => ({ commit: c, parent: parentOf(c) }))
    .filter((c) => c.parent && isIn(merged, c.parent) && isIn(c.commit, commit))
    .sort((a, b) => (isIn(a.commit, b.parent) ? -1 : isIn(b.commit, a.parent) ? 1 : 0));
  // One that did not begin where the last one ended is not told apart from the work of others.
  return found.reduce((line, c) => (!line.length || isIn(line.at(-1).commit, c.parent) ? [...line, c] : line), []);
}

const because = (cause, has = 'unknown') => ({ has, cause, files: [] });

/** The answer to one question, or nothing while git has to be asked more (lib/commits.mjs). `cut()`: where a shallow clone ends. */
function lookAt(ask, cut, { commit, merged, ofTask }) {
  const isHere = [ask.hasCommit(commit), ask.hasMerge(merged)].every(Boolean);
  const others = [...new Set(ofTask)].filter((c) => c !== merged && isId(c) && ask.hasMerge(c));
  if (ask.waits()) return null;
  if (!isHere) return because('clone');
  if (!ask.isIn(merged, commit)) return cut().length ? because('clone') : because('absent', 'no');
  if (cut().includes(merged)) return because('clone');
  const start = ask.parentOf(merged);
  const points = [...ownBetween(ask, merged, commit, others).flatMap((c) => [{ at: c.parent, own: false }, { at: c.commit, own: true }]), { at: commit, own: false }];
  const stops = points.map(({ at, own }) => ({ own, files: filesAt(ask, merged, at) }));
  const [change, since] = [merged, commit].map((at) => ask.changed(start, at));
  if (ask.waits()) return null;
  if (!change || !since || stops.some((s) => !s.files)) return because('clone');
  if (!change.length) return because('empty');
  const sinceStart = new Set(since.filter((c) => c.from !== c.to).map((c) => c.from));
  const found = change.map((c) => ({ change: c, parts: changeNow(ask, c, stops, sinceStart) }));
  const all = found.flatMap((f) => f.parts.map((x) => x.is));
  if (all.length && all.every((is) => is === 'held')) return { has: 'yes', cause: null, files: [] };
  const files = found.map((f) => ({ ...f, parts: f.parts.filter((x) => x.is !== 'held') })).filter((f) => f.parts.length);
  return { has: all.length && all.every((is) => is === 'back') ? 'no' : 'unknown', cause: files.length ? 'lines' : 'empty', files };
}

export const lookKey = (commit, merged, ofTask) => [commit, merged, ...[...ofTask].sort()].join(' ');
const isId = (c) => COMMIT.test(c ?? '');
const isQuestion = ({ commit, merged }) => isId(commit) && isId(merged);
/** More questions than this are not prepared together: each is asked for when its turn comes, and the answers are the same. */
const TOGETHER = 500;

export function createLook(git) {
  const ask = openCommits(git);
  const kept = new Map();
  let expected = () => [];
  const keyOf = (q) => lookKey(q.commit, q.merged, q.ofTask);
  /** The question and, with it, the expected ones that nobody asked yet. */
  function answer(question) {
    if (!isQuestion(question) || ask.isPartial()) return because('clone');
    const soon = new Map(expected().filter(isQuestion).map((q) => [keyOf(q), q]));
    const wanted = [question, ...[...soon].filter(([key]) => key !== keyOf(question) && !kept.has(key)).map(([, q]) => q).slice(0, TOGETHER)];
    let ends = null;
    const answers = ask.settle(wanted, (q) => lookAt(ask, () => (ends ??= shallowAt(git)), q)) ?? [because('clone')];
    answers.forEach((a, i) => kept.set(keyOf(wanted[i]), { question: wanted[i], ...a }));
    return answers[0];
  }
  const look = (commit, merged, ofTask = []) => {
    const question = { commit, merged, ofTask };
    const key = keyOf(question);
    if (!kept.has(key)) kept.set(key, { question, ...answer(question) });
    const { has, cause, files } = kept.get(key);
    return { has, cause, files };
  };
  return Object.assign(look, {
    ask,
    /** What will be asked, as a function that gives [{ commit, merged, ofTask }]: it runs when the first question comes. */
    expect: (questions) => { expected = questions; },
    /** The questions that were answered with this cause. */
    answeredWith: (cause) => [...kept.values()].filter((a) => a.cause === cause).map((a) => a.question),
  });
}

export function createContains(git) {
  const look = createLook(git);
  return (commit, merged, ofTask) => look(commit, merged, ofTask).has;
}
