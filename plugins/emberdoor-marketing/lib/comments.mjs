/**
 * A page without its HTML comments, read once from left to right. Node standard library only.
 * A comment ends at `-->` or `--!>`, and one that does not end runs to the end of the file. What a
 * script or a style holds is text: no comment starts there. A comment becomes one space, so the text
 * on its two sides cannot join into a new one.
 */
export function withoutComments(html) {
  const mark = /<!--|<(script|style)\b/gi;
  let out = '';
  let at = 0;
  for (let m = mark.exec(html); m; m = mark.exec(html)) {
    if (m[1]) {
      const end = new RegExp(`</${m[1]}\\b`, 'gi');
      end.lastIndex = mark.lastIndex;
      if (!end.exec(html)) break;
      mark.lastIndex = end.lastIndex;
      continue;
    }
    // `<!-->` is a whole comment; `<!--!>` is not one yet.
    const close = /--!?>/g;
    close.lastIndex = m.index + 2;
    let found = close.exec(html);
    if (found && found[0] === '--!>' && found.index < m.index + 4) found = close.exec(html);
    out += `${html.slice(at, m.index)} `;
    if (!found) return out;
    at = close.lastIndex;
    mark.lastIndex = close.lastIndex;
  }
  return out + html.slice(at);
}
