import { ok, cnm, guard, dict } from './result.mjs';
import { decodeText, normalizeNewlines } from './text.mjs';

const ESCAPES = { t: '\t', n: '\n', r: '\r', f: '\f' };

function unescape(raw, line) {
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const c = raw[i];
    if (c !== '\\') { out += c; continue; }
    i += 1;
    const e = raw[i];
    if (e === undefined) break; // trailing backslash at end of input is dropped
    if (e === 'u') {
      const hex = raw.slice(i + 1, i + 5);
      if (!/^[0-9a-fA-F]{4}$/.test(hex)) return cnm('bad-unicode-escape', `invalid \\u escape "${hex}"`, line);
      out += String.fromCharCode(parseInt(hex, 16));
      i += 4;
    } else {
      out += ESCAPES[e] ?? e;
    }
  }
  return ok(out);
}

/**
 * Java-style .properties. Separators are `=`, `:` or whitespace; `#` and `!` start
 * comments; a line ending in an odd number of backslashes continues on the next line
 * (leading whitespace of the continuation is dropped); `\uXXXX`, `\t \n \r \f`
 * escapes are decoded. Later duplicates overwrite earlier ones, as in java.util.Properties.
 * Decoded as UTF-8 (ISO-8859-1 legacy files are not detected).
 */
export function parseProperties(input) {
  return guard(() => {
    const decoded = decodeText(input);
    if (!decoded.ok) return decoded;
    const lines = normalizeNewlines(decoded.value).split('\n');
    const out = dict();
    for (let i = 0; i < lines.length; i += 1) {
      const startLine = i + 1;
      let logical = lines[i].replace(/^[ \t\f]+/, '');
      if (logical === '' || logical[0] === '#' || logical[0] === '!') continue;
      while (/(?:^|[^\\])(?:\\\\)*\\$/.test(logical) && i + 1 < lines.length) {
        i += 1;
        logical = logical.slice(0, -1) + lines[i].replace(/^[ \t\f]+/, '');
      }
      let k = 0;
      while (k < logical.length && !/[=:\s]/.test(logical[k])) {
        k += logical[k] === '\\' ? 2 : 1;
      }
      const rawKey = logical.slice(0, k);
      let rest = logical.slice(k).replace(/^[ \t\f]*/, '');
      if (rest[0] === '=' || rest[0] === ':') rest = rest.slice(1).replace(/^[ \t\f]*/, '');
      const key = unescape(rawKey, startLine);
      if (!key.ok) return key;
      const value = unescape(rest, startLine);
      if (!value.ok) return value;
      out[key.value] = value.value;
    }
    return ok(out);
  });
}
