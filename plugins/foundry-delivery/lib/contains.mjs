/**
 * Whether a commit still holds a merged change, from git alone. Node standard library only.
 *
 *   createContains(git) -> contains(commit, merged) -> 'yes' | 'no' | 'unknown'
 *
 * `merged` is the commit that the merge of the change made. That it is an ancestor is not enough: after a
 * revert it still is. So each place that the change touched is looked for in `commit` as well:
 *   no       the merge is not in its history, or every place is again what it was before the change
 *   yes      it is in its history and no place is what it was before. Later work on a place does not count
 *            against it: a repair is most often on the very lines of the change
 *   unknown  everything else: only some places are back, lines of the change were taken out, a file is
 *            gone, a binary file changed again, or this clone has not the commits
 *
 * Nothing is fetched, so a clone that left files out (`git clone --filter`) always gets `unknown`. A change that was brought to another branch as a copy is a different commit, so it is
 * not recognised. When a merge puts several commits on the branch without a commit of its own, only the
 * places of the last one are looked at.
 */
import { shallowAt } from './record-git.mjs';

const COMMIT = /^[a-f0-9]{40,64}$/;
/** No local replacement of a commit is believed. */
const HERE = { env: { GIT_NO_REPLACE_OBJECTS: '1' } };
const ABSENT = '000000';
const isFile = ({ mode }) => mode.startsWith('100');
/** Bytes as text and back without loss: neither a file nor its name has to be UTF-8. */
const text = (r) => r.out.toString('latin1');

/** What differs between two trees: Map(path in the first -> { before, after }), each { mode, id }. */
function changed(git, from, to, more = []) {
  const r = git(['diff-tree', '-r', '-z', '--raw', '--no-abbrev', '--no-ext-diff', ...(more.length ? more : ['--no-renames']), from, to], HERE);
  if (!r.ok) return null;
  const parts = text(r).split('\0').filter(Boolean);
  const found = new Map();
  for (let i = 0; i < parts.length;) {
    const [was, mode, id, now, status] = parts[i].slice(1).split(' ');
    found.set(parts[i + 1], { before: { mode: was, id }, after: { mode, id: now } });
    i += /^[RC]/.test(status) ? 3 : 2;
  }
  return found;
}

/** The hunks between two files, without context: { start, count } in the old and in the new one, and their lines. */
function hunksOf(git, from, to) {
  const r = git(['diff', '-U0', '--inter-hunk-context=0', '--no-color', '--no-ext-diff', '--no-textconv', '--diff-algorithm=myers', from, to], HERE);
  if (!r.ok) return null;
  const lines = text(r).split('\n');
  const hunks = [];
  for (let i = 0; i < lines.length; i += 1) {
    const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(lines[i]);
    if (!m) continue;
    const [a, b, c, d] = [m[1], m[2] ?? 1, m[3], m[4] ?? 1].map(Number);
    const body = [];
    while (body.length < b + d && i + 1 < lines.length) { i += 1; if (!lines[i].startsWith('\\')) body.push(lines[i].slice(1)); }
    hunks.push({ old: { start: a, count: b }, now: { start: c, count: d }, removed: body.slice(0, b), added: body.slice(b) });
  }
  return hunks.length ? hunks : null;
}

/** Without lines, a place is the gap after `start`; one line on each side of a gap belongs to it. */
const spanOf = ({ start, count }) => (count ? [start, start + count - 1] : [start + 0.5, start + 0.5]);
function touches(place, { old }) {
  const [from, to] = place.count ? spanOf(place) : [place.start, place.start + 1];
  const [low, high] = spanOf(old);
  return low <= to && from <= high;
}

const isText = (line) => line.trim() !== '';
const isShorter = ({ old, added }) => added.length < old.count;
/** One place of the change, against what was done to the file later: 'held', 'back' or 'unknown'. */
function placeNow(hunk, later) {
  const near = later.filter((l) => touches(hunk.now, l));
  if (!near.length) return 'held';
  const written = new Set(near.flatMap((l) => l.added));
  const old = hunk.removed.filter((l) => isText(l) && !hunk.added.includes(l));
  const back = old.filter((l) => written.has(l)).length;
  if (old.length && back) return back === old.length ? 'back' : 'unknown';
  const [from, to] = spanOf(hunk.now);
  const lost = near.filter(({ old: o }) => hunk.now.count && o.count && o.start <= to && from < o.start + o.count);
  const whole = Array.from({ length: hunk.now.count }, (_, i) => from + i).every((n) => lost.some(({ old: o }) => o.start <= n && n < o.start + o.count));
  // All that was added is out again, and nothing was written there.
  if (lost.length && whole && !hunk.removed.length && !written.size) return 'back';
  // Fewer lines than before, or a rewrite that goes over the edge of the place: a part may have been taken out.
  const beyond = lost.some(({ old: o }) => o.start < from || o.start + o.count - 1 > to);
  return lost.some(isShorter) || (whole && beyond) ? 'unknown' : 'held';
}

/** The places of one file that the change touched. `now` is what the file is in the later commit. */
function fileNow(git, { before, after }, now) {
  if (!now || now.id === after.id) return ['held'];
  if (now.id === before.id) return ['back'];
  // The change removed the file and there is another one now, or somebody removed it later.
  if (after.mode === ABSENT || now.mode === ABSENT) return ['unknown'];
  const isNew = before.mode === ABSENT;
  if (![...(isNew ? [] : [before]), after, now].every(isFile)) return ['unknown'];
  const later = hunksOf(git, after.id, now.id);
  if (isNew) return [later && later.every((l) => !isShorter(l)) ? 'held' : 'unknown'];
  const own = hunksOf(git, before.id, after.id);
  return own && later ? own.map((h) => placeNow(h, later)) : ['unknown'];
}

/** A clone that left files out brings each one from the network when it is asked for, and not every git can be told not to. */
const isPartial = (git) => git(['config', '--get-regexp', '^(extensions\\.partialclone|remote\\..*\\.promisor)$'], HERE).status !== 1;

function look(git, commit, merged) {
  if (![commit, merged].every((c) => COMMIT.test(c ?? '')) || isPartial(git)) return 'unknown';
  if (![commit, merged].every((c) => git(['cat-file', '-e', `${c}^{commit}`], HERE).ok)) return 'unknown';
  const cut = shallowAt(git);
  const { status } = git(['merge-base', '--is-ancestor', merged, commit], HERE);
  if (status === 1) return cut.length ? 'unknown' : 'no';
  if (status !== 0 || cut.includes(merged)) return 'unknown';
  const parent = git(['rev-parse', '--verify', '--quiet', `${merged}^1`], HERE);
  const start = parent.ok ? text(parent).trim() : text(git(['hash-object', '-t', 'tree', '--stdin'])).trim();
  const [change, later] = [changed(git, start, merged), changed(git, merged, commit, ['-M'])];
  if (!change || !later) return 'unknown';
  const places = [...change].flatMap(([file, c]) => fileNow(git, c, later.get(file)?.after));
  if (places.every((x) => x === 'held')) return 'yes';
  return places.every((x) => x === 'back') ? 'no' : 'unknown';
}

export function createContains(git) {
  const kept = new Map();
  return (commit, merged) => {
    const key = `${commit} ${merged}`;
    if (!kept.has(key)) kept.set(key, look(git, commit, merged));
    return kept.get(key);
  };
}
