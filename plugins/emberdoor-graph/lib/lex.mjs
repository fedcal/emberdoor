/**
 * A linear scanner for the JavaScript and TypeScript family: just enough to tell code from
 * comments, strings, templates and regular expressions, so that `import` inside a comment is not an
 * import. It is not a parser. One pass, no regular expression over the whole file.
 */

const IDENT_START = /[A-Za-z_$\u0080-\uffff]/;
const IDENT = /[A-Za-z0-9_$\u0080-\uffff]/;
/** After these, a `/` starts a regular expression rather than a division. */
const BEFORE_REGEX = new Set(['(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '+', '-', '*', '%', '^', '~', '>',
  'return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await']);
const MAX_TOKENS = 400_000;

/**
 * Tokens `{ t: 'id'|'str'|'punct'|'tpl', v, line }`, 'tpl' where a `${` opens and a backtick mark where such a
 * template ends, or `{ error }` when the file cannot be followed.
 */
export function tokenize(src, { jsx = false } = {}) {
  const out = [];
  const braces = []; // one entry per open `{`: true when it closes a template substitution
  let i = 0;
  let line = 1;
  // Where a search for a closing mark last gave up. Searching again before that point would make a
  // hostile one-line file quadratic.
  const gaveUp = { '"': 0, "'": 0, '/': 0 };
  const push = (t, v, at = line) => out.push({ t, v, line: at });

  /** From inside a template: stops after the closing backtick or after `${`. */
  const template = () => {
    while (i < src.length) {
      const c = src[i];
      if (c === '\\') { if (src[i + 1] === '\n') line += 1; i += 2; continue; }
      if (c === '`') { i += 1; return true; }
      if (c === '$' && src[i + 1] === '{') { i += 2; braces.push(true); return true; }
      if (c === '\n') line += 1;
      i += 1;
    }
    return false;
  };

  if (src.startsWith('#!')) while (i < src.length && src[i] !== '\n') i += 1;

  while (i < src.length) {
    if (out.length > MAX_TOKENS) return { error: 'too many tokens' };
    const c = src[i];
    if (c === '\n') { line += 1; i += 1; continue; }
    if (c === ' ' || c === '\t' || c === '\r') { i += 1; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i += 1; continue; }
    if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      if (end === -1) return { error: 'unterminated comment' };
      for (let j = i; j < end; j += 1) if (src[j] === '\n') line += 1;
      i = end + 2;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      if (i >= gaveUp[c]) while (j < src.length && src[j] !== c && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
      if (i < gaveUp[c] || src[j] !== c) {
        gaveUp[c] = Math.max(gaveUp[c], j);
        // In JSX an apostrophe in running text is ordinary.
        if (jsx) { push('punct', c); i += 1; continue; }
        return { error: 'unterminated string' };
      }
      push('str', src.slice(i + 1, j));
      i = j + 1;
      continue;
    }
    if (c === '`') {
      const at = line;
      i += 1;
      const from = i;
      const depth = braces.length;
      if (!template()) return { error: 'unterminated template literal' };
      // A template with no substitution is a literal; `value` keeps it usable as a specifier.
      if (braces.length === depth) push('str', src.slice(from, i - 1), at);
      else push('tpl', '', at);
      continue;
    }
    if (c === '{') { braces.push(false); push('punct', c); i += 1; continue; }
    if (c === '}') {
      i += 1;
      if (braces.pop()) {
        const depth = braces.length;
        if (!template()) return { error: 'unterminated template literal' };
        if (braces.length > depth) push('tpl', ''); else push('punct', '`');
        continue;
      }
      push('punct', '}');
      continue;
    }
    if (c === '/') {
      const prev = out[out.length - 1];
      const closingTag = jsx && src[i - 1] === '<';
      if (!closingTag && i >= gaveUp['/'] && (!prev || prev.t === 'tpl' || ((prev.t === 'punct' || prev.t === 'id') && BEFORE_REGEX.has(prev.v)))) {
        let j = i + 1;
        let inClass = false;
        while (j < src.length && src[j] !== '\n' && (inClass || src[j] !== '/')) {
          if (src[j] === '\\') j += 1;
          else if (src[j] === '[') inClass = true;
          else if (src[j] === ']') inClass = false;
          j += 1;
        }
        if (src[j] === '/') { push('punct', 'regex'); i = j + 1; continue; }
        gaveUp['/'] = j;
      }
      push('punct', '/');
      i += 1;
      continue;
    }
    if (IDENT_START.test(c)) {
      let j = i + 1;
      while (j < src.length && IDENT.test(src[j])) j += 1;
      push('id', src.slice(i, j));
      i = j;
      continue;
    }
    push('punct', c);
    i += 1;
  }
  if (braces.includes(true)) return { error: 'unterminated template literal' };
  return { tokens: out };
}
