/**
 * Why a commit cannot be said to hold a merged change: where it does not stand, and which later commits did it.
 * Node standard library only.
 *
 *   createTouched(git, look) -> touched(commit, merged, ofTask) -> null | { cause, places, commits }
 *
 * It judges nothing: `look` (lib/contains.mjs) says whether the change is held, and null means that it is. `cause`
 * is the one of `look`. With 'lines', each of `places` is one place with one cause:
 *   { file, lines: { from, to } | null, is, commits }   the lines as the commit has them; null without lines
 *   is   'rewritten'  something else was written there      'back'   it is again what it was before the change
 *        'gone'       the file is not there any more
 * `commits` are the later commits that did it, the oldest first; the one beside `places` has them all.
 *
 * The commits are the ones of one line of history, from the merge to the commit, always by the first parent that
 * still leads back to the merge. So work of another branch has the name of the merge that brought it, which is the
 * commit that a forge knows, and what differs along that line is all that differs. The same commits always give the
 * same answer: a person's word is bound to it (lib/confirmations.mjs).
 */
import { lookKey } from './contains.mjs';
import { HERE, changedInEach, hunksOf, isThere, nameOf, text } from './diff.mjs';
import { moved, spanOf, touches } from './places.mjs';

/** The line of history from the merge to the commit, as [{ from, to }], the oldest first; null when git does not give it. */
function lineTo(git, merged, commit) {
  const r = git(['rev-list', '--ancestry-path', '--parents', `${merged}..${commit}`], HERE);
  if (!r.ok) return null;
  const parents = new Map(text(r).split('\n').filter(Boolean).map((l) => l.split(' ')).map(([id, ...of]) => [id, of]));
  const line = [];
  for (let at = commit; at !== merged;) {
    const from = parents.get(at)?.find((c) => c === merged || parents.has(c));
    if (!from) return null;
    line.push({ from, to: at });
    at = from;
  }
  return line.reverse();
}

/** What a hunk wrote, as lines. Where it only took lines out, the line before them. */
const writtenBy = ({ now }) => (now.count ? spanOf(now) : { from: Math.max(1, now.start), to: Math.max(1, now.start) });

/** One part of a change after one more commit: whether that commit wrote on it, and where its lines are now. */
function partAfter(git, part, entry, commit) {
  const add = (more) => ({ ...part, ...more, commits: [...part.commits, commit] });
  const [was, is] = [isThere(entry.before), isThere(entry.after)];
  if (part.what === 'mode') return entry.before.mode === entry.after.mode ? part : add();
  if (part.what !== 'content') return was && is && entry.from === entry.to ? part : add();
  if (entry.before.id === entry.after.id) return part;
  const hunks = part.place && was && is ? hunksOf(git, entry.before.id, entry.after.id) : null;
  if (!hunks) return add();
  const { span, place } = part;
  const now = { span: moved(span, hunks), written: part.written.map((w) => moved(w, hunks)) };
  const hit = hunks.filter((h) => touches(span, place.old.count > 0, [h]));
  return hit.length ? add({ ...now, written: [...now.written, ...hit.map(writtenBy)] }) : { ...part, ...now };
}

/** The file of a change along the line: its name, whether it is there, what became of each part, and who wrote in it at all. */
function follow(git, { change, parts }, steps) {
  const made = isThere(change.after);
  const start = {
    name: made ? change.to : change.from, there: made, any: [],
    parts: parts.map((x) => ({ ...x, span: x.place && spanOf(x.place.now), written: [], commits: [] })),
  };
  return steps.reduce((at, { commit, entries }) => {
    const entry = entries.find((e) => (at.there ? e.from === at.name : e.to === at.name && isThere(e.after)));
    if (!entry) return at;
    return { name: entry.to, there: isThere(entry.after), any: [...at.any, commit], parts: at.parts.map((x) => partAfter(git, x, entry, commit)) };
  }, start);
}

function linesOf({ span, written }) {
  const all = written.length ? written : span && span.from <= span.to && Number.isFinite(span.to) ? [span] : [];
  return all.length ? { from: Math.min(...all.map((w) => w.from)), to: Math.max(...all.map((w) => w.to)) } : null;
}

/** The places of one file, each with the commits that wrote there. A place that nobody touched alone has the ones of the whole file. */
function placesOf(git, file, steps) {
  const end = follow(git, file, steps);
  const { from, to, after } = file.change;
  const near = steps.filter((s) => s.entries.some((e) => [e.from, e.to].some((name) => name === from || name === to))).map((s) => s.commit);
  return end.parts.map((x) => ({
    file: nameOf(end.name), lines: end.there ? linesOf(x) : null,
    is: x.is === 'back' ? 'back' : end.there || !isThere(after) ? 'rewritten' : 'gone',
    commits: [x.commits, end.any, near].find((list) => list.length) ?? [],
  }));
}

function explain(git, { has, cause, files }, commit, merged) {
  if (has === 'yes') return null;
  if (cause !== 'lines') return { cause, places: [], commits: [] };
  const line = lineTo(git, merged, commit);
  const changes = line && changedInEach(git, line);
  if (!changes) return { cause: 'clone', places: [], commits: [] };
  const steps = line.map(({ to }, i) => ({ commit: to, entries: changes[i] }));
  const places = files.flatMap((f) => placesOf(git, f, steps));
  const named = new Set(places.flatMap((x) => x.commits));
  return { cause, places, commits: steps.map((s) => s.commit).filter((c) => named.has(c)) };
}

export function createTouched(git, look) {
  const kept = new Map();
  return (commit, merged, ofTask = []) => {
    const key = lookKey(commit, merged, ofTask);
    if (!kept.has(key)) kept.set(key, explain(git, look(commit, merged, ofTask), commit, merged));
    return kept.get(key);
  };
}
