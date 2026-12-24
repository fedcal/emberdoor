import { ok, cnm, guard, dict } from './result.mjs';
import { readLines } from './text.mjs';

function unquote(s) {
  return s.length >= 2 && s[0] === '"' && s[s.length - 1] === '"' ? s.slice(1, -1) : s;
}

/**
 * INI / `.inf` (secedit exports). Accepts UTF-8 and UTF-16LE/BE, with or without a BOM
 * (the real encoding of secedit output is [UNVERIFIED], so both are handled).
 * `;` and `#` start comment lines. Keys before any section land in section "".
 * Quoted keys (`"MACHINE\Foo"=4,1`) are unquoted. A repeated key keeps the last
 * value and is listed in `duplicates`. A line that is not blank, comment, `[section]`
 * or `key=value` is could-not-measure.
 */
export function parseIni(input) {
  return guard(() => {
    const lines = readLines(input);
    if (!lines.ok) return lines;
    const sections = dict();
    const duplicates = [];
    let current = '';
    for (let i = 0; i < lines.value.length; i += 1) {
      const text = lines.value[i].trim();
      if (text === '' || text[0] === ';' || text[0] === '#') continue;
      if (text[0] === '[') {
        if (text[text.length - 1] !== ']') return cnm('bad-section', 'section header is not closed', i + 1);
        current = text.slice(1, -1).trim();
        if (!sections[current]) sections[current] = dict();
        continue;
      }
      const eq = text.indexOf('=');
      if (eq < 1) return cnm('bad-line', 'expected key=value', i + 1);
      const key = unquote(text.slice(0, eq).trim());
      if (key === '') return cnm('bad-line', 'empty key', i + 1);
      const value = text.slice(eq + 1).trim();
      if (!sections[current]) sections[current] = dict();
      if (key in sections[current]) duplicates.push({ section: current, key, line: i + 1 });
      sections[current][key] = value;
    }
    return ok(sections, { duplicates });
  });
}
