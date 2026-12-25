/**
 * Whether the lines that a change wrote still stand. Pure functions. Node standard library only.
 *
 *   placeNow(place, segments, sinceBefore) -> 'held' | 'back' | 'unknown'
 *   WHOLE_FILE                              the place of a new file: all that is in it
 *
 * A hunk is { old, now }, each { start, count } as git gives them without context; `place` is one hunk of the
 * change. `sinceBefore` are the hunks from the file before the change to the file of the release, or null when the
 * change made the file. `segments` go from the change to the release: [{ hunks, own }], in order, and `own` is one
 * that another merged change of the same task wrote.
 *
 *   held      every line that the change wrote stands as it was written, or an `own` segment wrote on it, and no line
 *             that the change took out is there again at its place
 *   back      the place is what it was before the change, and no more what the change made of it
 *   unknown   everything else. That somebody else wrote on the lines can be a repair, or a return to what was
 *             there before with other work on top: the two look the same, so neither is proven
 *
 *   spanOf(side) -> { from, to }, touches(span, tookOut, hunks), moved(span, hunks)   the parts of that answer, for the
 *             ones who look for the commits that wrote on the lines (lib/touched.mjs)
 */

/** The first and the last line. Without lines it is the gap before `from`, and `to` is the line before that. */
export const spanOf = ({ start, count }) => {
  const from = count ? start : start + 1;
  return { from, to: from + count - 1 };
};
const overlaps = (a, b) => a.from <= b.to && a.to >= b.from;
/** On the lines, or right beside them. */
const isNear = (a, b) => overlaps(a, { from: b.from - 1, to: b.to + 1 });

export const WHOLE_FILE = Object.freeze({ old: { start: 0, count: 0 }, now: { start: 1, count: Infinity } });

/**
 * Whether hunks touch what the change wrote. Where it also took lines out, new lines right beside the place count:
 * they can be the ones that it took out.
 */
export const touches = (span, tookOut, hunks) => hunks.some(({ old, now }) => (old.count > 0 && overlaps(spanOf(old), span)) || (tookOut && now.count > 0 && isNear(spanOf(old), span)));

/** Whether every one of these lines is taken out by `hunks`. */
function areOut({ from, to }, hunks) {
  const next = hunks.map(({ old }) => ({ ...spanOf(old), count: old.count })).filter((s) => s.count).reduce((n, s) => (s.from <= n && s.to >= n ? s.to + 1 : n), from);
  return next > to;
}

/** Where the lines are after `hunks`, together with what was written on them. */
export function moved(span, hunks) {
  const all = hunks.map(({ old, now }) => ({ old: spanOf(old), now: spanOf(now), more: now.count - old.count }));
  const sum = (list) => list.reduce((n, h) => n + h.more, 0);
  const inside = all.filter((h) => overlaps(h.old, span));
  const before = sum(all.filter((h) => h.old.to < span.from && !inside.includes(h)));
  const [first, last] = [inside[0], inside.at(-1)];
  return {
    from: first && first.old.from < span.from ? first.now.from : span.from + before,
    to: last && last.old.to > span.to ? last.now.to : span.to + before + sum(inside),
  };
}

export function placeNow({ old, now }, segments, sinceBefore) {
  const tookOut = old.count > 0;
  const same = sinceBefore !== null && !sinceBefore.some((h) => isNear(spanOf(h.old), spanOf(old)));
  let span = spanOf(now);
  let written = false;
  for (const { hunks, own } of segments) {
    if (touches(span, tookOut, hunks)) {
      if (!own) return same ? 'back' : 'unknown';
      written = true;
    }
    span = moved(span, hunks);
  }
  if (same) return written ? 'back' : 'unknown';
  return sinceBefore === null || areOut(spanOf(old), sinceBefore) ? 'held' : 'unknown';
}
