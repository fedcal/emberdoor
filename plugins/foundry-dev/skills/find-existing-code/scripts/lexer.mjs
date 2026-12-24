// Foundry: a small lexer for ten languages, enough to compare code and to find its definitions.
// It is not a parser: it knows comments, strings, names and symbols, and nothing about types.
// Apache-2.0. Node >= 22, standard library only.

const HASH_COMMENT = new Set(['python', 'php']);
const NAME_START = /[\p{L}_$]/u;
const NAME = /[\p{L}\p{N}_$]+/uy;
const NUMBER = /\d[\w.]*/y;
const REGEX = /\/(?![*/])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n[])+\/[a-z]*/y;
const KEYWORDS = new Set(('abstract as async await break case catch class const continue def default defer del do elif else enum except export extends final finally fn for from func fun function go if impl implements import in instanceof interface is lambda let loop match mod module mut namespace new not and or null nil None of override package pass private protected pub public raise range return select self static struct super switch this throw throws trait true false True False try type typeof use using val var void when where while with yield').split(' '));

/** End of a quoted string that starts at `i`; a template's `${ }` may hold strings of its own. */
function stringEnd(s, i, lang) {
  const q = s[i];
  if (lang === 'python' && s.startsWith(q.repeat(3), i)) { const e = s.indexOf(q.repeat(3), i + 3); return e < 0 ? s.length : e + 3; }
  if ((lang === 'java' || lang === 'kotlin' || lang === 'csharp') && s.startsWith('"""', i)) { const e = s.indexOf('"""', i + 3); return e < 0 ? s.length : e + 3; }
  const verbatim = lang === 'csharp' && s[i - 1] === '@';
  const raw = lang === 'go' && q === '`';
  for (let j = i + 1; j < s.length; j += 1) {
    if (s[j] === '\\' && !verbatim && !raw) { j += 1; continue; }
    if (q === '`' && lang === 'js' && s[j] === '$' && s[j + 1] === '{') {
      let depth = 1;
      for (j += 2; j < s.length && depth; j += 1) {
        if (s[j] === '{') depth += 1; else if (s[j] === '}') depth -= 1;
        else if (s[j] === '`' || s[j] === '"' || s[j] === "'") j = stringEnd(s, j, lang) - 1;
      }
      j -= 1; continue;
    }
    if (s[j] === q) return j + 1;
    if (s[j] === '\n' && q !== '`' && !verbatim && lang !== 'php' && lang !== 'rust') return j; // an unclosed quote ends with its line
  }
  return s.length;
}

const regexMayStart = (prev) => !prev || (prev.kind === 'symbol' && !')]}'.includes(prev.text)) || (prev.kind === 'keyword' && !['this', 'super', 'null', 'true', 'false'].includes(prev.text));

/** [{ kind: name | keyword | string | number | symbol | comment, text, at, line }] */
export function tokenise(source, lang) {
  const out = []; let line = 1; let prev = null;
  for (let i = 0; i < source.length;) {
    const c = source[i]; let end; let kind;
    if (c === '\n') { line += 1; i += 1; continue; }
    if (/\s/.test(c)) { i += 1; continue; }
    const block = c === '/' && source[i + 1] === '*';
    const lineComment = (c === '/' && source[i + 1] === '/' && lang !== 'python') || (c === '#' && HASH_COMMENT.has(lang) && source[i + 1] !== '[');
    if (block) { const e = source.indexOf('*/', i + 2); end = e < 0 ? source.length : e + 2; kind = 'comment'; }
    else if (lineComment) { const e = source.indexOf('\n', i); end = e < 0 ? source.length : e; kind = 'comment'; }
    else if (lang === 'rust' && c === "'" && /^'[\p{L}_]\w*(?!')/u.test(source.slice(i, i + 40))) { end = i + /^'\w+/u.exec(source.slice(i, i + 40))[0].length; kind = 'symbol'; } // a lifetime
    else if (c === '"' || c === "'" || (c === '`' && (lang === 'js' || lang === 'go'))) { end = stringEnd(source, i, lang); kind = 'string'; }
    else if (c === '/' && lang === 'js' && regexMayStart(prev) && ((REGEX.lastIndex = i), REGEX.test(source))) { end = REGEX.lastIndex; kind = 'string'; }
    else if (/\d/.test(c)) { NUMBER.lastIndex = i; NUMBER.test(source); end = NUMBER.lastIndex; kind = 'number'; }
    else if (NAME_START.test(c)) { NAME.lastIndex = i; NAME.test(source); end = NAME.lastIndex; kind = 'name'; }
    else { end = i + 1; kind = 'symbol'; }
    end = Math.max(end, i + 1);
    const text = source.slice(i, end);
    const token = { kind: kind === 'name' && KEYWORDS.has(text) ? 'keyword' : kind, text, at: i, line };
    out.push(token);
    if (kind !== 'comment') prev = token;
    for (let j = i; j < end; j += 1) if (source.charCodeAt(j) === 10) line += 1;
    i = end;
  }
  return out;
}

/** The source with comments and strings blanked, so a pattern never matches inside them. Same length. */
export function blank(source, tokens) {
  let out = ''; let from = 0;
  for (const t of tokens) {
    if (t.kind !== 'comment' && t.kind !== 'string') continue;
    out += source.slice(from, t.at) + t.text.replace(/[^\n]/g, ' ');
    from = t.at + t.text.length;
  }
  return out + source.slice(from);
}

const NOT_A_METHOD = '(?!(?:if|for|while|switch|catch|return|function|with|using|lock|foreach|new|else|do|try|await|throw|yield|super|typeof)\\b)';
const TYPED = `^[ \\t]*(?:@\\w+[ \\t]+)*(?:(?:public|private|protected|internal|static|final|abstract|virtual|override|async|sealed|synchronized)[ \\t]+)+(?:[\\w<>\\[\\],.? ]+[ \\t]+)?${NOT_A_METHOD}(\\w+)[ \\t]*(?:<[^>()]*>)?\\(`;
const CLASS = '^[ \\t]*(?:[\\w]+[ \\t]+)*(?:class|interface|record|struct|object|trait|enum)[ \\t]+(\\w+)';
/** Each pattern captures the name; `m` so that `^` is a line. They run on blanked text. */
const DEFINITIONS = {
  js: ['\\bfunction\\b\\s*\\*?\\s*([\\w$]+)\\s*(?:<[^>()]*>)?\\(', '^[ \\t]*(?:export[ \\t]+)?(?:const|let|var)[ \\t]+([\\w$]+)[^=\\n;]*=[ \\t]*(?:async[ \\t]*)?(?:function\\b|<[^>()]*>\\(|\\([^()]*(?:\\([^()]*\\)[^()]*)*\\)[^=;{\\n]*=>|[\\w$]+[ \\t]*=>)', `^[ \\t]+(?:(?:public|private|protected|static|async|readonly|override)[ \\t]+|\\*[ \\t]*)*${NOT_A_METHOD}([\\w$]+)[ \\t]*(?:<[^>()]*>)?\\([^()]*(?:\\([^()]*\\)[^()]*)*\\)[^=;{}\\n()]*\\{`, '^[ \\t]*(?:export[ \\t]+)?(?:default[ \\t]+)?(?:abstract[ \\t]+)?class[ \\t]+([\\w$]+)'],
  python: ['^[ \\t]*(?:async[ \\t]+)?def[ \\t]+(\\w+)', '^[ \\t]*class[ \\t]+(\\w+)'],
  go: ['^func[ \\t]+(?:\\([^)]*\\)[ \\t]*)?(\\w+)', '^type[ \\t]+(\\w+)[ \\t]+(?:struct|interface)'],
  java: [TYPED, CLASS],
  csharp: [TYPED, CLASS],
  kotlin: ['\\bfun[ \\t]+(?:<[^>]*>[ \\t]*)?(?:[\\w<>?]+\\.)?(\\w+)', CLASS],
  rust: ['\\bfn[ \\t]+(\\w+)', '^[ \\t]*(?:pub(?:\\([^)]*\\))?[ \\t]+)?(?:struct|enum|trait)[ \\t]+(\\w+)'],
  php: ['\\bfunction[ \\t]+&?(\\w+)', CLASS],
  css: ['(--[\\w-]+)[ \\t]*:'],
};
const MAX_BODY = 6000;

/** The end of the definition that starts at `at`: its matching brace, its indented block, or its statement. */
function bodyEnd(code, at, lang) {
  const limit = Math.min(code.length, at + MAX_BODY);
  if (lang === 'css') { const e = code.slice(at, limit).search(/[;}]/); return e < 0 ? limit : at + e; }
  if (lang === 'python') {
    const start = code.lastIndexOf('\n', at) + 1;
    const indent = /^[ \t]*/.exec(code.slice(start))[0].length;
    let depth = 0; let pos = start; let first = true;
    for (const l of code.slice(start, limit).split('\n')) {
      if (!first && depth <= 0 && l.trim() && /^[ \t]*/.exec(l)[0].length <= indent) return pos;
      for (const c of l) depth += '([{'.includes(c) ? 1 : ')]}'.includes(c) ? -1 : 0;
      first = false; pos += l.length + 1;
    }
    return limit;
  }
  let round = 0; let curly = 0;
  for (let i = at; i < limit; i += 1) {
    const c = code[i];
    if (c === '(' || c === '[') round += 1;
    else if (c === ')' || c === ']') { round -= 1; if (round < 0) return i; }
    else if (c === '{' && round === 0) curly += 1;
    else if (c === '}' && round === 0) { curly -= 1; if (curly <= 0) return i + 1; }
    else if (c === ';' && round === 0 && curly === 0) return i;
  }
  return limit;
}

/** [{ name, line, params, doc, body, tokens }]: what a reader would call a function, a type or a design token. */
export function definitions({ lang, text }, tokens = tokenise(text, lang)) {
  const code = blank(text, tokens);
  const lineOf = (at) => { let n = 1; for (let i = 0; i < at; i += 1) if (code.charCodeAt(i) === 10) n += 1; return n; };
  const found = new Map();
  for (const source of DEFINITIONS[lang] ?? []) {
    for (const m of code.matchAll(new RegExp(source, 'gmu'))) {
      const at = m.index + m[0].lastIndexOf(m[1]);
      if (found.has(at)) continue;
      const end = bodyEnd(code, at, lang);
      const open = code.indexOf('(', at);
      const close = open < 0 ? -1 : code.indexOf(')', open);
      const params = open >= 0 && open < end && close > 0 && close < end ? text.slice(open + 1, close).replace(/\s+/g, ' ').trim() : '';
      found.set(at, { name: m[1], at, end, line: lineOf(at), params, doc: docOf(text, tokens, m.index, end, lang), body: text.slice(at, end) });
    }
  }
  return [...found.values()].sort((a, b) => a.at - b.at);
}

/** The comment right above, or a Python docstring. */
function docOf(text, tokens, at, end, lang) {
  let doc = ''; let edge = at;
  for (let i = tokens.findLastIndex((t) => t.at < at + 1 && t.kind === 'comment' && t.at + t.text.length <= at + 1); i >= 0 && tokens[i].kind === 'comment'; i -= 1) {
    const t = tokens[i];
    if (/\S/.test(text.slice(t.at + t.text.length, edge)) || /\n[ \t]*\n/.test(text.slice(t.at + t.text.length, edge))) break;
    doc = `${t.text} ${doc}`; edge = t.at;
  }
  if (lang === 'python') doc += tokens.find((t) => t.at > at && t.at < end && t.kind === 'string' && /^("""|''')/.test(t.text))?.text ?? '';
  return doc.replace(/[/*#"'\s]+/g, ' ').trim();
}
