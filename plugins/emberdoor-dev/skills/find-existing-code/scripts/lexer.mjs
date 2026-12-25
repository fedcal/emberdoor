// Emberdoor: a small lexer for ten languages, enough to compare code and to find its definitions.
// It is not a parser: it knows comments, strings, names and symbols, and nothing about types.
// Apache-2.0. Node >= 22, standard library only.

const HASH_COMMENT = new Set(['python', 'php']);
const NAME_START = /[\p{L}_$]/u;
const LETTER = /[\p{L}\p{N}]/u;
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
/** The apostrophe of "Don't" in the text of a page: it touches the word before it, and that word is no keyword. */
const inWord = (prev, source, i) => source[i] === "'" && prev?.kind === 'name' && prev.at + prev.text.length === i && LETTER.test(source[i + 1] ?? '');

/** [{ kind: name | keyword | string | number | symbol | comment, text, at, line }] */
export function tokenise(source, lang) {
  const out = []; let line = 1; let prev = null;
  for (let i = 0; i < source.length;) {
    const c = source[i]; let end; let kind;
    if (c === '\n') { line += 1; i += 1; continue; }
    if (/\s/.test(c)) { i += 1; continue; }
    const block = c === '/' && source[i + 1] === '*';
    const url = lang === 'css' && source[i - 1] === ':'; // url(http://...) in a style sheet
    const lineComment = (c === '/' && source[i + 1] === '/' && lang !== 'python' && !url) || (c === '#' && HASH_COMMENT.has(lang) && source[i + 1] !== '[');
    if (block) { const e = source.indexOf('*/', i + 2); end = e < 0 ? source.length : e + 2; kind = 'comment'; }
    else if (lineComment) { const e = source.indexOf('\n', i); end = e < 0 ? source.length : e; kind = 'comment'; }
    else if (lang === 'rust' && c === "'" && /^'[\p{L}_]\w*(?!')/u.test(source.slice(i, i + 40))) { end = i + /^'\w+/u.exec(source.slice(i, i + 40))[0].length; kind = 'symbol'; } // a lifetime
    else if (lang === 'js' && inWord(prev, source, i)) { end = i + 1; kind = 'symbol'; }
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
  const parts = []; let from = 0;
  for (const t of tokens) {
    if (t.kind !== 'comment' && t.kind !== 'string') continue;
    parts.push(source.slice(from, t.at), t.text.replace(/[^\n]/g, ' '));
    from = t.at + t.text.length;
  }
  return parts.join('') + source.slice(from);
}

const IMPORT = /^\s*(import\b(?!\s*\()|from\s+\S+\s+import\b|using\s+[\w.]+\s*;|use\s+[\w\\:]+|package\b|export\s+(\*|\{[^}]*\})\s+from\b)/;
const REQUIRE = /^\s*(const|let|var)\s+[^=]+=\s*require\(/;
const balance = (line) => (line.match(/[({]/g) ?? []).length - (line.match(/[)}]/g) ?? []).length;

/** The numbers of the lines that only bring in names. A `require` whose line opens a block is code. */
export function importLines(text) {
  const found = new Set(); let open = 0;
  text.split('\n').forEach((l, i) => {
    if (!open && !IMPORT.test(l) && !(REQUIRE.test(l) && balance(l) === 0)) return;
    found.add(i + 1);
    open = Math.max(0, open + balance(l));
  });
  return found;
}
