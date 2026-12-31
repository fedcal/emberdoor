/** HTML comments in Markdown, for the two extractors that read it. */

/**
 * The part of a line outside HTML comments, and whether a comment is still open after it. A comment
 * mark inside backticks is text.
 */
export function outsideComments(line, open) {
  const masked = line.replace(/`[^`]*`/g, (m) => ' '.repeat(m.length));
  let text = '';
  let at = 0;
  let inside = open;
  while (at < line.length) {
    const mark = (inside ? line : masked).indexOf(inside ? '-->' : '<!--', at);
    if (mark === -1) { if (!inside) text += line.slice(at); break; }
    if (!inside) text += line.slice(at, mark);
    at = mark + (inside ? 3 : 4);
    inside = !inside;
  }
  return { text, open: inside };
}
