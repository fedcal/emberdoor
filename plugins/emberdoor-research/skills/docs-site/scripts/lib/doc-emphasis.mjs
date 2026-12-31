/**
 * Which stars and underscores of Markdown are marks, by the rules of CommonMark 0.31.2, section 6.2 ("Emphasis and
 * strong emphasis"). Everything that is not in a pair is text: `_id`, `a_b_c`, `2 * 3`. Pure; no I/O.
 */
const SPACE = /^$|^[\s\p{Zs}]$/u;
/** U+0000 stands for a piece already taken, such as code or a link: its first and last marks are punctuation. */
const PUNCTUATION = /^[\u0000\p{P}\p{S}]$/u;

/** The runs of one mark, each with whether it can open and close. */
function runsIn(text) {
  return [...text.matchAll(/\*+|_+/g)].map((m) => {
    const before = [...text.slice(Math.max(0, m.index - 2), m.index)].at(-1) ?? '';
    const after = [...text.slice(m.index + m[0].length, m.index + m[0].length + 2)][0] ?? '';
    const left = !SPACE.test(after) && (!PUNCTUATION.test(after) || SPACE.test(before) || PUNCTUATION.test(before));
    const right = !SPACE.test(before) && (!PUNCTUATION.test(before) || SPACE.test(after) || PUNCTUATION.test(after));
    const star = m[0][0] === '*';
    return {
      mark: m[0][0], length: m[0].length, from: m.index, to: m.index + m[0].length,
      opens: left && (star || !right || PUNCTUATION.test(before)), closes: right && (star || !left || PUNCTUATION.test(after)),
    };
  });
}

/** Rule 9 and 10: a run that can do both pairs with another only when the sum of the two is no multiple of three. */
const fits = (a, b) => a.mark === b.mark && !((a.closes || b.opens) && (a.length + b.length) % 3 === 0 && (a.length % 3 || b.length % 3));

/** The pairs of `text`, by their start: `{ from, to, size }`, marks included; `size` is 2 for strong emphasis. */
export function emphasisIn(text) {
  const pairs = [];
  const openers = [];
  // Where a search for an opener ended with none, so that a long text is not searched again and again.
  const floor = new Map();
  for (const run of runsIn(text)) {
    while (run.closes && run.from < run.to) {
      const kind = `${run.mark}${run.opens}${run.length % 3}`;
      let k = openers.length - 1;
      while (k >= (floor.get(kind) ?? 0) && !fits(openers[k], run)) k -= 1;
      if (k < (floor.get(kind) ?? 0)) { floor.set(kind, openers.length); break; }
      const open = openers[k];
      const size = open.to - open.from > 1 && run.to - run.from > 1 ? 2 : 1;
      pairs.push({ from: open.to - size, to: run.from + size, size });
      open.to -= size;
      run.from += size;
      openers.length = open.from < open.to ? k + 1 : k;
      for (const [key, at] of floor) floor.set(key, Math.min(at, openers.length));
    }
    if (run.opens && run.from < run.to) openers.push(run);
  }
  return pairs.sort((a, b) => a.from - b.from || b.to - a.to);
}

/** The underscores of one line that are text and not marks, each with the letters beside it: `a_b`, `_id`. */
export function literalUnderscores(line) {
  const text = line.replace(/(?<!`)(`+)(?!`).+?(?<!`)\1(?!`)/g, '\u0000');
  const marks = new Set(emphasisIn(text).flatMap(({ from, to, size }) => Array.from({ length: size }, (_, k) => [from + k, to - 1 - k]).flat()));
  return [...text.matchAll(/_/g)].filter((m) => !marks.has(m.index))
    .map((m) => `${/[\p{L}\p{N}]*$/u.exec(text.slice(0, m.index))[0]}_${/^[\p{L}\p{N}]*/u.exec(text.slice(m.index + 1))[0]}`);
}
