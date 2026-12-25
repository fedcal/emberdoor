/**
 * Whether a commit still holds a merged change, from git alone. Node standard library only.
 *
 *   createContains(git) -> contains(commit, merged, ofTask) -> 'yes' | 'no' | 'unknown'
 *   createLook(git)     -> look(commit, merged, ofTask)     -> { has, cause, files }   the same, with why it is not a yes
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
import { shallowAt } from './record-git.mjs';
import { HERE, NOTHING, changed, hunksOf, isThere, text } from './diff.mjs';
import { WHOLE_FILE, placeNow } from './places.mjs';

const COMMIT = /^[a-f0-9]{40,64}$/;
const isFile = ({ mode }) => mode.startsWith('100');
const isSame = (a, b) => a.mode === b.mode && a.id === b.id;

/** The files of one later commit, against the ones that the merge left: by name, and where a file went that has no more its name. */
function filesAt(git, merged, commit) {
  const [plain, followed] = ['--no-renames', '-M'].map((how) => changed(git, merged, commit, how));
  if (!plain || !followed) return null;
  const byName = new Map(plain.map((c) => [c.to, c.after]));
  const went = new Map(followed.filter((c) => c.from !== c.to).map((c) => [c.from, c.after]));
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
function contentNow(git, { before, after }, stops) {
  const now = stops.at(-1).file;
  if (now.id === after.id) return [content('held')];
  const isNew = !isThere(before);
  const readable = [...(isNew ? [] : [before]), after, ...stops.map((s) => s.file)].every((f) => f && isFile(f));
  const places = !readable ? null : isNew ? [WHOLE_FILE] : hunksOf(git, before.id, after.id);
  if (now.id === before.id) return (places ?? [null]).map((p) => content('back', p));
  if (!places) return [content('unknown')];
  const segments = stops.map(({ file, own }, i) => ({ own, hunks: hunksOf(git, i ? stops[i - 1].file.id : after.id, file.id) }));
  const sinceBefore = isNew ? null : hunksOf(git, before.id, now.id);
  if ((!isNew && !sinceBefore) || segments.some((s) => !s.hunks)) return [content('unknown')];
  return places.map((p) => content(placeNow(p, segments, sinceBefore), p));
}

/** Everything that the change did to one file, each as 'held', 'back' or 'unknown'. `sinceStart` is where the files of before the change went. */
function changeNow(git, change, stops, sinceStart) {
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
    ...(before.id !== after.id ? contentNow(git, change, at) : []),
  ];
}

/** A clone that left files out brings each one from the network when it is asked for, and not every git can be told not to. */
const isPartial = (git) => git(['config', '--get-regexp', '^(extensions\\.partialclone|remote\\..*\\.promisor)$'], HERE).status !== 1;

/** Questions about commits: `isIn` says whether one is in the history of another, as git's own exit code. */
const asking = (git) => ({
  isHere: (c) => COMMIT.test(c ?? '') && git(['cat-file', '-e', `${c}^{commit}`], HERE).ok,
  isIn: (old, commit) => git(['merge-base', '--is-ancestor', old, commit], HERE).status,
  parentOf: (c) => { const r = git(['rev-parse', '--verify', '--quiet', `${c}^1`], HERE); return r.ok ? text(r).trim() : null; },
});

/** The other changes of the task between the merge and the commit, each with the state right before it, the oldest first. */
function ownBetween({ isHere, isIn, parentOf }, merged, commit, ofTask) {
  const found = [...new Set(ofTask)].filter((c) => c !== merged && isHere(c)).map((c) => ({ commit: c, parent: parentOf(c) }))
    .filter((c) => c.parent && isIn(merged, c.parent) === 0 && isIn(c.commit, commit) === 0)
    .sort((a, b) => (isIn(a.commit, b.parent) === 0 ? -1 : isIn(b.commit, a.parent) === 0 ? 1 : 0));
  // One that did not begin where the last one ended is not told apart from the work of others.
  return found.reduce((line, c) => (!line.length || isIn(line.at(-1).commit, c.parent) === 0 ? [...line, c] : line), []);
}

const because = (cause, has = 'unknown') => ({ has, cause, files: [] });

function lookAt(git, commit, merged, ofTask) {
  const ask = asking(git);
  if (![commit, merged].every((c) => COMMIT.test(c ?? '')) || isPartial(git) || ![commit, merged].every(ask.isHere)) return because('clone');
  const cut = shallowAt(git);
  const inHistory = ask.isIn(merged, commit);
  if (inHistory === 1) return cut.length ? because('clone') : because('absent', 'no');
  if (inHistory !== 0 || cut.includes(merged)) return because('clone');
  const start = ask.parentOf(merged) ?? text(git(['hash-object', '-t', 'tree', '--stdin'])).trim();
  const points = [...ownBetween(ask, merged, commit, ofTask).flatMap((c) => [{ at: c.parent, own: false }, { at: c.commit, own: true }]), { at: commit, own: false }];
  const stops = points.map(({ at, own }) => ({ own, files: filesAt(git, merged, at) }));
  const [change, since] = [start, start].map((s, i) => changed(git, s, i ? commit : merged, '-M'));
  if (!change || !since || stops.some((s) => !s.files)) return because('clone');
  if (!change.length) return because('empty');
  const sinceStart = new Set(since.filter((c) => c.from !== c.to).map((c) => c.from));
  const found = change.map((c) => ({ change: c, parts: changeNow(git, c, stops, sinceStart) }));
  const all = found.flatMap((f) => f.parts.map((x) => x.is));
  if (all.length && all.every((is) => is === 'held')) return { has: 'yes', cause: null, files: [] };
  const files = found.map((f) => ({ ...f, parts: f.parts.filter((x) => x.is !== 'held') })).filter((f) => f.parts.length);
  return { has: all.length && all.every((is) => is === 'back') ? 'no' : 'unknown', cause: files.length ? 'lines' : 'empty', files };
}

export const lookKey = (commit, merged, ofTask) => [commit, merged, ...[...ofTask].sort()].join(' ');

export function createLook(git) {
  const kept = new Map();
  return (commit, merged, ofTask = []) => {
    const key = lookKey(commit, merged, ofTask);
    if (!kept.has(key)) kept.set(key, lookAt(git, commit, merged, ofTask));
    return kept.get(key);
  };
}

export function createContains(git) {
  const look = createLook(git);
  return (commit, merged, ofTask) => look(commit, merged, ofTask).has;
}
