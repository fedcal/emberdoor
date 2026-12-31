/**
 * A linear scanner for the JavaScript and TypeScript family: just enough to tell code from
 * comments, strings, templates and regular expressions, so that `import` inside a comment is not an
 * import. It is not a parser. One pass, no regular expression over the whole file.
 */

const IDENT_START = /[A-Za-z_$]|[^\x00-\x7f\s]/;
const IDENT = /[A-Za-z0-9_$]|[^\x00-\x7f\s]/;
const SPACE = /\s/; // the byte order mark and the Unicode spaces included
const LINE_END = /[\n\r\u2028\u2029]/;
/** After these, a `/` starts a regular expression rather than a division. */
const BEFORE_REGEX = new Set(['(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';', '+', '-', '*', '%', '^', '~', '>',
  'return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw', 'case', 'do', 'else', 'yield', 'await']);
/** After `)`, only when it closes the condition of one of these. */
const CONDITION = new Set(['if', 'while', 'for', 'with']);
/** After these a `/` may be either: `{}` ends a block or a value, `++` stands before or after. */
const EITHER = new Set(['}', '+', '-']);
/** Text that matters if the scanner took it for a string, a comment or a regular expression by mistake. */
const LOADS = /\b(?:import|require)\s{0,20}\(|\b(?:import|from)\s{0,20}['"]/;
const MAX_TOKENS = 400_000;

/**
 * `tokens`: `{ t: 'id'|'str'|'punct'|'tpl', v, line }`, 'tpl' where a `${` opens (`text`: what stands before the first one) and a backtick mark where such a
 * template ends. `hidden`: `{ at, line }`, before which token a comment, string or template holds words that load
 * a file; `either` when it is a regular expression that may be a division. `unsure`: slashes that could be read two ways: the token of the first, the lines that depend on
 * one, and the token from which everything does.
 * `{ error }` when the file cannot be followed. `check` throws when the time is over.
 */
export function tokenize(src, { jsx = false, check = () => {} } = {}) {
  const out = [];
  const braces = []; // one entry per open `{`: true when it closes a template substitution
  let i = 0;
  let line = 1;
  // Where a search for a closing mark last gave up. Searching again before that point would make a
  // hostile one-line file quadratic.
  const gaveUp = { '"': 0, "'": 0, '/': 0 };
  let afterCondition = false; // the last token is the `)` of a condition
  const push = (t, v, at = line) => { out.push({ t, v, line: at }); afterCondition = false; };
  const hidden = [];
  const unsure = { first: Infinity, lines: new Set(), rest: Infinity };
  const conceal = (from, to, at = line) => { if (LOADS.test(src.slice(from, to))) hidden.push({ at: out.length, line: at }); };
  const parens = []; // one entry per open `(`: true when it opens a condition
  const opensCondition = () => {
    const [before, last] = out.slice(-2);
    const word = last ?? before;
    return word?.t === 'id' && (CONDITION.has(word.v) ? !(last && before.v === '.') : word.v === 'await' && before?.v === 'for');
  };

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

  for (let turn = 1; i < src.length; turn += 1) {
    if (turn % 4096 === 0) check();
    if (out.length > MAX_TOKENS) return { error: 'too many tokens' };
    const c = src[i];
    if (c === '\n') { line += 1; i += 1; continue; }
    if (c === ' ' || SPACE.test(c)) { i += 1; continue; }
    if (c === '/' && src[i + 1] === '/') {
      const from = i;
      while (i < src.length && !LINE_END.test(src[i])) i += 1;
      conceal(from, i);
      continue;
    }
    if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      if (end === -1) return { error: 'unterminated comment' };
      conceal(i, end);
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
      conceal(i, j + 1);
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
      conceal(from, i, at);
      // A template with no substitution is a literal; `value` keeps it usable as a specifier.
      if (braces.length === depth) push('str', src.slice(from, i - 1), at);
      else { push('tpl', '', at); out[out.length - 1].text = src.slice(from, i - 2); }
      continue;
    }
    if (c === '{') { braces.push(false); push('punct', c); i += 1; continue; }
    if (c === '}') {
      i += 1;
      if (braces.pop()) {
        const depth = braces.length;
        const from = i;
        const at = line;
        if (!template()) return { error: 'unterminated template literal' };
        conceal(from, i, at);
        if (braces.length > depth) push('tpl', ''); else push('punct', '`');
        continue;
      }
      push('punct', '}');
      continue;
    }
    if (c === '/') {
      const prev = out[out.length - 1];
      const closingTag = jsx && src[i - 1] === '<';
      if (!closingTag && i >= gaveUp['/'] && (!prev || prev.t === 'tpl' || afterCondition || ((prev.t === 'punct' || prev.t === 'id') && BEFORE_REGEX.has(prev.v)))) {
        let j = i + 1;
        let inClass = false;
        while (j < src.length && src[j] !== '\n' && (inClass || src[j] !== '/')) {
          if (src[j] === '\\') j += 1;
          else if (src[j] === '[') inClass = true;
          else if (src[j] === ']') inClass = false;
          j += 1;
        }
        if (src[j] === '/') {
          const inside = src.slice(i + 1, j);
          if (prev?.t === 'punct' && EITHER.has(prev.v) && /["'`]/.test(inside)) {
            unsure.first = Math.min(unsure.first, out.length);
            unsure.lines.add(line);
            if (inside.includes('`')) unsure.rest = Math.min(unsure.rest, out.length);
          }
          if (prev?.t === 'punct' && EITHER.has(prev.v) && LOADS.test(inside)) hidden.push({ at: out.length, line, either: true });
          push('punct', 'regex');
          i = j + 1;
          continue;
        }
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
    if (c === '(') parens.push(opensCondition());
    push('punct', c);
    afterCondition = c === ')' && parens.pop() === true;
    i += 1;
  }
  if (braces.includes(true)) return { error: 'unterminated template literal' };
  return { tokens: out, hidden, unsure };
}
