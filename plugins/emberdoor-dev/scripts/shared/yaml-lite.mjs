/**
 * The little YAML that the settings of a tool are written in. Node standard library only.
 *
 *   unreadable(text)         why the document is not one this reads, or null. Ask it first.
 *   linesOf(text)            the lines without comments, empty lines and document marks.
 *   block(lines, key, top)   what stands under `key`: { value, lines }, or null. top: only a key with no indentation.
 *   child(block, key)        { found } with the block of a key of that map, or null there; null when the map has a form
 *                            this does not read.
 *   items(block)             its list, or null when it has a form this does not read. One value is a list of one.
 *
 * It is not a YAML parser, and it does not try to know every form that YAML has. It knows one: a map of plain keys, each on
 * its own line, that holds plain values, plain lists and maps of the same kind. Everything else, such as an anchor, a
 * tag, an alias, a merge or a map in braces, it says it cannot read, and a check then answers "cannot be told".
 */

const QUOTED = /^(?:"[^"\\]*"|'[^']*')$/;
/** Without its comment: a # at the start or after a space, outside quotes. */
const bare = (line) => /^((?:"(?:[^"\\]|\\.)*"|'[^']*'|(?<=\S)#|[^"'#]|["'])*)/.exec(line)[1].trimEnd();
const indentOf = (line) => line.length - line.trimStart().length;
/** An alias, an anchor, a tag, a map, a list or a block of text where a plain value is expected. */
const SPECIAL = /^[[\]{}&*!|>?@`%]/;
const KEY = /^\s*("[^"\\]+"|'[^']+'|:?[A-Za-z0-9_][A-Za-z0-9_./ -]*?)\s*:(?:\s|$)/;
const unquote = (s) => (QUOTED.test(s) ? s.slice(1, -1) : s);
const keyOf = (line) => { const m = KEY.exec(line); return m ? unquote(m[1]) : null; };

const documentLines = (text) => text.replace(/^\uFEFF/, '').split(/\r?\n/).map(bare).filter((l) => l.trim());
export const linesOf = (text) => documentLines(text).filter((l) => !/^(?:---|\.\.\.|%.*)$/.test(l));

/** One plain value as text, or null. A backslash in double quotes is an escape, and is not read. */
function plain(text) {
  const t = text.trim();
  if (!t || SPECIAL.test(t) || (!/^["']/.test(t) && /^- |:(?:\s|$)/.test(t)) || /^(?:~|null)$/i.test(t)) return null;
  return /^["']/.test(t) && !QUOTED.test(t) ? null : unquote(t);
}

/** The lines are a map of plain keys at the indentation of the first; deeper lines, and what goes on with a list, belong to a key. */
function plainMap(lines) {
  const depth = indentOf(lines[0] ?? '');
  const own = lines.filter((l) => indentOf(l) <= depth && !/^\s*(?:- |-$|[\]}],?$)/.test(l));
  const keys = own.map((l) => (indentOf(l) === depth ? keyOf(l) : null));
  if (lines.length && (!own.length || own[0] !== lines[0])) return null;
  return keys.includes(null) || new Set(keys).size !== keys.length ? null : keys;
}

export function unreadable(text) {
  if (/\r(?!\n)|[\u0085\u2028\u2029]/.test(text)) return 'it breaks a line with a character that is not a line feed';
  const all = documentLines(text);
  if (all.filter((l) => /^---/.test(l)).some((l) => l !== '---')) return 'the document starts on the line of its mark';
  const start = all.findIndex((l) => !l.startsWith('%'));
  const opened = start < 0 ? [] : all.slice(start);
  const rest = opened[0] === '---' ? opened.slice(1) : opened;
  if (rest.some((l, i) => /^(?:---$|%)/.test(l) || (l === '...' && i < rest.length - 1))) return 'it holds more than one document';
  const lines = linesOf(text);
  if (!lines.length || (lines.length === 1 && /^\{\s*\}$/.test(lines[0]))) return null;
  if (indentOf(lines[0])) return 'its first key is indented';
  return plainMap(lines) ? null : 'it is not a map of plain keys, each on its own line and only once';
}

export function block(lines, key, top = false) {
  const at = lines.findIndex((l) => (!top || indentOf(l) === 0) && keyOf(l) === key);
  if (at < 0) return null;
  const depth = indentOf(lines[at]);
  const rest = lines.slice(at + 1);
  const end = rest.findIndex((l) => indentOf(l) < depth || (indentOf(l) === depth && !/^\s*(?:- |-$|[\]}])/.test(l)));
  return { value: lines[at].slice(KEY.exec(lines[at])[0].trimEnd().length).trim(), lines: end < 0 ? rest : rest.slice(0, end) };
}

export function child(map, key) {
  if (map.value === '{}' || map.value === '~' || map.value === 'null') return map.lines.length ? null : { found: null };
  if (map.value || !(map.lines.length ? plainMap(map.lines) : [])) return null;
  const depth = indentOf(map.lines[0] ?? '');
  return { found: block(map.lines.map((l) => l.slice(Math.min(depth, indentOf(l)))), key, true) };
}

/** A flow list, split at its commas, not at those inside quotes or the braces of a pattern. */
const flowItems = (body) => (body.match(/(?:"[^"]*"|'[^']*'|\{[^}]*\}|[^,"'{])+/g) ?? []).map((x) => x.trim()).filter(Boolean);

export function items({ value, lines }) {
  const all = [value, ...lines.map((l) => l.trim())].join(' ').trim();
  let list;
  if (value.startsWith('[')) list = all.endsWith(']') ? flowItems(all.slice(1, -1)) : null;
  else if (value) list = lines.length ? null : [value];
  else list = lines.every((l) => /^\s*- \s*\S/.test(l)) ? lines.map((l) => l.trim().slice(2)) : null;
  const read = list?.map(plain) ?? null;
  return read === null || read.includes(null) ? null : read;
}
