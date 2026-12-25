/**
 * The words of one block as one text, with the way back to the source. The lines are put together with `\n`; between
 * two of them the source may also hold spaces and the signs of a quote, and these belong to that `\n`.
 */
export function rawOf(lines, more = {}) {
  const text = lines.map((line) => line.text).join('\n');
  const starts = [];
  let next = 0;
  for (const line of lines) { starts.push(next); next += line.text.length + 1; }
  let near = 0;
  /** The place in the source of a character of `text`. The places are asked for nearly in order. */
  const at = (index) => {
    while (near > 0 && starts[near] > index) near -= 1;
    while (near + 1 < starts.length && starts[near + 1] <= index) near += 1;
    return lines[near].at + index - starts[near];
  };
  return { ...more, text, at, from: lines[0].at };
}
