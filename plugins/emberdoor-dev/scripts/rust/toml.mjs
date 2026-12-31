/**
 * The settings in a TOML file of Cargo or rustup. Node standard library only.
 *
 *   settingsIn(text)   [{ name, value }] for every key, wherever it stands: its last part, and its strings, one or a list
 *                      over any number of lines, or null for another kind of value. A reason, as text, when the
 *                      file has a form this does not read.
 *
 * The table a key belongs to is not said. Escapes are read, because Cargo reads them: "clipp\u0079" is a key and
 * "\x2d-cap-lints=allow" is a flag. A string over several lines is not read.
 */

const TOKEN = /[ \t]+|\r?\n|#[^\n]*|("(?:[^"\\\r\n]|\\[^\r\n])*"|'[^'\r\n]*')|([A-Za-z0-9_+:-]+)|([[\]{}=,.])/y;
const ESCAPE = /\\(?:u([0-9a-f]{4})|U([0-9a-f]{8})|x([0-9a-f]{2})|(["\\bfnrte]))/gi;
const PLAIN = { b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', e: '\u001b' };
const LAST = 0x10ffff;

/** The text of a quoted string, or null for an escape TOML does not have. */
function unquote(quoted) {
  if (quoted.startsWith("'")) return quoted.slice(1, -1);
  let known = true;
  const text = quoted.slice(1, -1).replace(ESCAPE, (all, u4, u8, x2, one) => {
    if (one) return PLAIN[one] ?? one;
    const code = Number.parseInt(u4 ?? u8 ?? x2, 16);
    known &&= code <= LAST;
    return code <= LAST ? String.fromCodePoint(code) : '';
  });
  return known && !quoted.slice(1, -1).replace(ESCAPE, '').includes('\\') ? text : null;
}

/** [{ text, kind: 'string' | 'bare' | 'mark' }], or the reason they cannot be told. */
function tokens(text) {
  const out = [];
  let at = text.startsWith('\ufeff') ? 1 : 0;
  while (at < text.length) {
    if (text.startsWith('"""', at) || text.startsWith("'''", at)) return 'holds a string over several lines, which this check does not read';
    TOKEN.lastIndex = at;
    const [all, quoted, bare, mark] = TOKEN.exec(text) ?? [];
    const value = quoted ? unquote(quoted) : bare ?? mark;
    if (all === undefined || value === null) return 'has a form this check does not read';
    if (value !== undefined) out.push({ text: value, kind: quoted ? 'string' : bare ? 'bare' : 'mark' });
    at += all.length;
  }
  return out;
}

const isMark = (token, mark) => token?.kind === 'mark' && token.text === mark;

function valueAt(list, start) {
  if (list[start]?.kind === 'string') return [list[start].text];
  if (!isMark(list[start], '[')) return null;
  const strings = [];
  let depth = 0;
  for (let i = start; i < list.length; i += 1) {
    if (isMark(list[i], '[')) depth += 1;
    else if (isMark(list[i], ']')) { depth -= 1; if (!depth) return strings; }
    else if (list[i].kind === 'string') strings.push(list[i].text);
  }
  return null;
}

export function settingsIn(text) {
  const list = tokens(text);
  if (typeof list === 'string') return list;
  return list.flatMap((token, i) => (i && isMark(token, '=') && list[i - 1].kind !== 'mark' ? [{ name: list[i - 1].text, value: valueAt(list, i + 1) }] : []));
}
