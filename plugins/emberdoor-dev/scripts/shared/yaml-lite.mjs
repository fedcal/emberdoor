/**
 * The little YAML that the settings of a tool are written in. Node standard library only.
 *
 *   linesOf(text)            the lines without comments, empty lines and document marks.
 *   block(lines, key, top)   what stands under `key`: { value, lines }, or null. top: only a key with no indentation.
 *   items(block)             its list, or null when it has a form this does not read. One value is a list of one.
 *   unreadable(text)         why a key could stand here unseen, or null.
 *
 * It is not a YAML parser. What it does not read it says, so that a check can answer "cannot be told".
 */

const unquote = (s) => { const t = s.trim(); const m = /^(["'])(.*)\1$/.exec(t); return m ? m[2] : t; };
/** Without its comment: a # at the start or after a space, outside quotes. */
const bare = (line) => /^((?:"[^"]*"|'[^']*'|(?<=\S)#|[^"'#]|["'])*)/.exec(line)[1].trimEnd();
const indentOf = (line) => line.length - line.trimStart().length;
/** An alias, an anchor, a tag, a map or a block of text where a plain value is expected. */
const SPECIAL = /^[{&*!|>]/;

export const linesOf = (text) => text.replace(/^\uFEFF/, '').split(/\r?\n/).map(bare).filter((l) => l.trim() && !/^(?:---|\.\.\.|%.*)$/.test(l));

/** Split a flow list at its commas, not at those inside quotes or braces. */
const flowItems = (body) => (body.match(/(?:"[^"]*"|'[^']*'|\{[^}]*\}|[^,"'{])+/g) ?? []).map(unquote).filter(Boolean);

export function block(lines, key, top = false) {
  const at = lines.findIndex((l) => (!top || indentOf(l) === 0) && new RegExp(`^\\s*["']?${key}["']?\\s*:(?:\\s|$)`).test(l));
  if (at < 0) return null;
  const depth = indentOf(lines[at]);
  const rest = lines.slice(at + 1);
  const end = rest.findIndex((l) => indentOf(l) < depth || (indentOf(l) === depth && !/^\s*(?:- |\])/.test(l)));
  return { value: lines[at].slice(lines[at].indexOf(':') + 1).trim(), lines: end < 0 ? rest : rest.slice(0, end) };
}

export function items({ value, lines }) {
  const all = [value, ...lines.map((l) => l.trim())].join(' ').trim();
  if (value.startsWith('[')) return all.endsWith(']') ? flowItems(all.slice(1, -1)) : null;
  if (value) return lines.length || SPECIAL.test(value) ? null : [unquote(value)];
  if (!lines.every((l) => /^\s*- \s*\S/.test(l))) return null;
  const list = lines.map((l) => l.trim().slice(2).trim());
  return list.some((x) => SPECIAL.test(x)) ? null : list.map(unquote);
}

export function unreadable(text) {
  const lines = linesOf(text);
  if (/^\s*\{\s*\S/.test(lines[0] ?? '') && !/^\s*\{\s*\}\s*$/.test(lines[0])) return 'it is one map in braces';
  if (indentOf(lines[0] ?? '')) return 'its first key is indented';
  if (lines.some((l) => /^\s*[!&*]\S*\s.*:/.test(l))) return 'a key has a tag, an anchor or an alias';
  if (lines.some((l) => /^\s*(?:<<|\?)\s*:?(?:\s|$)/.test(l))) return 'it merges another map into its keys';
  if (lines.some((l) => /^\s*"[^"]*\\[^"]*"\s*:/.test(l))) return 'a key is written with an escape';
  return null;
}
