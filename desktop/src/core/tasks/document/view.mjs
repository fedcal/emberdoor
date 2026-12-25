/**
 * The lines of a quote, an item or a whole text, asked for one at a time, so that what holds them ends where its last
 * block does. A line that is `lazy` has no sign of the quote, or not the indent of the item: it is theirs only if a
 * paragraph goes on with it, and nothing else may take it.
 */

/** `read` gives the line of a number, or nothing after the last one. */
export function viewOf(read) {
  const known = [];
  const line = (at) => {
    while (known.length <= at) {
      if (known.at(-1) === null) return null;
      known.push(read(known.length) ?? null);
    }
    return known[at];
  };
  return {
    line,
    /** The line, when it is there and has every sign and indent of what holds it. */
    own(at) {
      const found = line(at);
      return found === null || found.lazy ? null : found;
    },
    /** What is left of a line once its first words are read. */
    put(at, rest) { known[at] = rest; },
  };
}
