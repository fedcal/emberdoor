// Emberdoor: what a file defines, and the names that stand outside every definition it recognised.
// Patterns on text whose comments and strings are blanked: no parser, so a form may be missed. What is
// missed is not dropped: `leftovers` returns it, and the search says "not read" with the place.
// Apache-2.0. Node >= 22, standard library only.
import path from 'node:path';
import { blank, importLines, tokenise } from './lexer.mjs';

const RESERVED = '(?!(?:if|for|while|switch|catch|return|function|with|using|lock|foreach|new|else|do|try|await|throw|yield|super|typeof|case|goto|delete|in|of)\\b)';
const PARENS = '\\([^()]*(?:\\([^()]*\\)[^()]*)*\\)';
/** What follows a name when its value is a function: `function`, `(a) =>`, `<T>(a: T) =>`, `a =>`. */
const JS_FUNCTION = `(?:async\\b[ \\t]*)?(?:function\\b|(?:<[^>()]*>)?${PARENS}[^=;{},\\n]*=>|[\\w$]+[ \\t]*=>)`;
const JS_WORDS = '(?:(?:export|default|declare|public|private|protected|static|readonly|override|async|get|set|const|let|var|abstract|accessor)[ \\t]+)*';
const MODIFIERS = '(?:(?:public|private|protected|internal|static|final|abstract|virtual|override|async|sealed|synchronized|default|native|partial|extern|unsafe|readonly)[ \\t]+)';
const ANNOTATIONS = '(?:@\\w+(?:\\([^()\\n]*\\))?[ \\t]+)*';
const TYPE = `${RESERVED}[\\w.]+(?:<[^;(){}=]*>)?(?:\\[\\]|\\?)*`;
const TYPED = [
  { is: 'function', re: `^[ \\t]*${ANNOTATIONS}${MODIFIERS}+(?:[\\w<>\\[\\],.? ]+[ \\t]+)?${RESERVED}(\\w+)[ \\t]*(?:<[^>()]*>)?\\(` },
  // Without a modifier it needs a type before the name and a body, an arrow or a semicolon after the brackets.
  { is: 'function', re: `^[ \\t]*${ANNOTATIONS}(?:<[^>()]*>[ \\t]*)?${TYPE}[ \\t]+${RESERVED}(\\w+)[ \\t]*(?:<[^>()]*>)?${PARENS}\\s*(?:throws[ \\t]+[\\w., \\t]+\\s*|where[^{;]*)?(?=\\{|;|=>)` },
  { is: 'function', re: `^[ \\t]+${ANNOTATIONS}${RESERVED}([A-Z]\\w*)[ \\t]*${PARENS}\\s*(?:throws[ \\t]+[\\w., \\t]+\\s*)?(?=\\{)` },
];
const CLASS = { is: 'type', re: '^[ \\t]*(?:[\\w]+[ \\t]+)*(?:class|interface|record|struct|object|trait|enum)[ \\t]+(\\w+)' };

/** `re` captures the name, `m` makes `^` a line. `is` says where it ends and whether it has parameters. */
const DEFINITIONS = {
  js: [
    { is: 'function', re: '^[ \\t]*(?:export[ \\t]+)?(?:default[ \\t]+)?(?:declare[ \\t]+)?(?:async[ \\t]+)?function\\b\\s*\\*?\\s*([\\w$]+)\\s*(?:<[^>()]*>)?\\(' },
    { is: 'function', re: `^[ \\t]*${JS_WORDS}(#?[\\w$]+)[^=\\n;(){}]*=[ \\t]*${JS_FUNCTION}` },
    { is: 'function', re: `^[ \\t]*(?:[\\w$]+\\.)+([\\w$]+)[ \\t]*=[ \\t]*${JS_FUNCTION}` },
    { is: 'member', re: `(?:^[ \\t]+|[{,][ \\t]*)([\\w$]+)[ \\t]*:[ \\t]*${JS_FUNCTION}` },
    { is: 'member', re: `(?:^[ \\t]+|[{,][ \\t]*)(?:(?:public|private|protected|static|async|readonly|override|get|set)[ \\t]+|\\*[ \\t]*)*${RESERVED}(#?[\\w$]+)[ \\t]*(?:<[^>()]*>)?${PARENS}[^=;{}\\n()]*(?=\\{)` },
    { is: 'type', re: '^[ \\t]*(?:export[ \\t]+)?(?:default[ \\t]+)?(?:declare[ \\t]+)?(?:abstract[ \\t]+|const[ \\t]+)?(?:class|interface|enum|type|namespace)[ \\t]+([\\w$]+)(?=[\\s<={])' },
    { is: 'value', re: '^(?:export[ \\t]+)?(?:declare[ \\t]+)?(?:const|let|var)\\s+([\\w$]+|\\{[^}=]*\\}|\\[[^\\]=]*\\])' },
    { is: 'value', re: '^(?:module\\.)?exports\\.([\\w$]+)[ \\t]*=(?!=)' },
    { is: 'value', re: '^(?:export[ \\t]+default\\b(?!\\s+(?:abstract\\s+)?(?:async\\s+)?(?:function\\b\\s*\\*?\\s*[\\w$]|(?:class|interface)\\s+[\\w$]))|module\\.exports[ \\t]*=(?!\\s*(?:async\\s+)?function\\s+[\\w$]))()' },
  ],
  python: [{ is: 'block', re: '^[ \\t]*(?:async[ \\t]+)?def[ \\t]+(\\w+)' }, { is: 'type', re: '^[ \\t]*class[ \\t]+(\\w+)' }, { is: 'value', re: '^([A-Za-z_]\\w*)[ \\t]*(?::[^=\\n]+)?=(?!=)' }],
  go: [{ is: 'function', re: '^func[ \\t]+(?:\\([^)]*\\)[ \\t]*)?(\\w+)' }, { is: 'type', re: '^type[ \\t]+(\\w+)' }, { is: 'value', re: '^(?:var|const)[ \\t]+(\\w+)' }],
  java: [...TYPED, CLASS],
  csharp: [...TYPED, CLASS],
  kotlin: [{ is: 'function', re: '\\bfun[ \\t]+(?:<[^>]*>[ \\t]*)?(?:[\\w<>?]+\\.)?(\\w+)' }, CLASS, { is: 'value', re: '^(?:(?:private|internal|public|const|lateinit)[ \\t]+)*(?:val|var|typealias)[ \\t]+(?:[\\w<>?]+\\.)?(\\w+)' }],
  rust: [{ is: 'function', re: '\\bfn[ \\t]+(\\w+)' }, { is: 'type', re: '^[ \\t]*(?:pub(?:\\([^)]*\\))?[ \\t]+)?(?:struct|enum|trait|union|type|mod)[ \\t]+(\\w+)' }, { is: 'value', re: '^[ \\t]*(?:pub(?:\\([^)]*\\))?[ \\t]+)?(?:const|static)[ \\t]+(?:mut[ \\t]+)?(?!fn\\b)(\\w+)' }, { is: 'value', re: '\\bmacro_rules![ \\t]*(\\w+)' }],
  php: [{ is: 'function', re: '\\bfunction[ \\t]+&?(\\w+)' }, CLASS, { is: 'value', re: '^(\\$\\w+)[ \\t]*=(?!=)' }, { is: 'value', re: '^const[ \\t]+(\\w+)' }],
  css: [{ is: 'token', re: '((?:--|\\$)[\\w-]+)[ \\t]*:' }, { is: 'rule', re: '(?<![\\w)-])(\\.[A-Za-z_][\\w-]*)(?=[^;{}]*\\{)' }, { is: 'rule', re: '@(?:mixin|function)[ \\t]+([\\w-]+)' }],
};
for (const list of Object.values(DEFINITIONS)) for (const d of list) d.match = new RegExp(d.re, 'gmu');

/** Where each bracket closes. An unclosed one closes at the end of the file, so nothing after it is lost. */
function brackets(code) {
  const close = new Map(); const open = [];
  for (let i = 0; i < code.length; i += 1) {
    const c = code[i];
    if (c === '(' || c === '[' || c === '{') open.push([i, c === '(' ? ')' : c === '[' ? ']' : '}']);
    else if ((c === ')' || c === ']' || c === '}') && open.some((o) => o[1] === c)) {
      while (open.at(-1)[1] !== c) close.set(open.pop()[0], i);
      close.set(open.pop()[0], i);
    }
  }
  for (const [i] of open) close.set(i, code.length);
  return close;
}

const indentAt = (code, at) => { const s = code.lastIndexOf('\n', at) + 1; return /^[ \t]*/.exec(code.slice(s, s + 200))[0].length; };
const GOES_ON = /[=,(+\-*/&|?:.<>{[]\s*$/;
const NEXT_GOES_ON = /^\s*(?:$|[^\w@$#\s]|(?:where|throws|extends|implements)\b)/;

/** The end of the definition whose name is at `at`: its block, its statement or its declaration. */
function endOf(code, at, is, lang, close) {
  if (is === 'token') { const e = code.slice(at).search(/[;}]/); return e < 0 ? code.length : at + e; }
  if (is === 'rule') { const o = code.indexOf('{', at); return o < 0 ? code.length : close.get(o) + 1; }
  const indent = indentAt(code, at);
  for (let i = at; i < code.length; i += 1) {
    const c = code[i];
    if (close.has(i)) {
      const block = c === '{' && lang !== 'python';
      i = close.get(i);
      // After its block it ends, unless the same line goes on: `{ id } | { draft }`, `(): { a } {`.
      if (block && !/^[ \t]*[|&?:.=({]/.test(code.slice(i + 1, i + 80))) return Math.min(i + 1, code.length);
      continue;
    }
    if (c === '}' || c === ')' || c === ']') return i; // the bracket around it
    if (c === ';' && lang !== 'python') return i;
    if (c === ',' && is === 'member') return i;
    if (c === '\n') {
      const rest = code.slice(i + 1, i + 400); const next = rest.split('\n', 1)[0];
      if (lang === 'python') {
        const line = rest.split('\n').find((l) => l.trim());
        if (line !== undefined && /^[ \t]*/.exec(line)[0].length <= indent) return i;
      } else if (!GOES_ON.test(code.slice(Math.max(at, i - 200), i)) && !NEXT_GOES_ON.test(next) && indentAt(code, i + 1) <= indent) return i;
    }
  }
  return code.length;
}

/** The last index whose value is <= x in an ascending list, or -1. */
function lastAtMost(list, x, value = (v) => v) {
  let lo = 0; let hi = list.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (value(list[mid]) <= x) lo = mid + 1; else hi = mid; }
  return lo - 1;
}

/** The comment right above, or a Python docstring. */
function docOf(text, comments, strings, from, at, end, lang) {
  let doc = ''; let edge = from;
  for (let i = lastAtMost(comments, from - 1, (t) => t.at); i >= 0; i -= 1) {
    const t = comments[i]; const between = text.slice(t.at + t.text.length, edge);
    if (/\S/.test(between) || /\n[ \t]*\n/.test(between)) break;
    doc = `${t.text} ${doc}`; edge = t.at;
  }
  if (lang === 'python') {
    const s = strings[lastAtMost(strings, at, (t) => t.at) + 1];
    if (s && s.at < end && /^("""|''')/.test(s.text)) doc += s.text;
  }
  return doc.replace(/[/*#"'\s]+/g, ' ').trim();
}

/** [{ name, at, from, end, line, params, doc, body }]: functions, types, exported or top-level values, design tokens. */
export function definitions({ file = '', lang, text }, tokens = tokenise(text, lang)) {
  const code = blank(text, tokens);
  const close = brackets(code);
  const comments = tokens.filter((t) => t.kind === 'comment');
  const strings = tokens.filter((t) => t.kind === 'string');
  const newlines = []; for (let i = 0; i < text.length; i += 1) if (text.charCodeAt(i) === 10) newlines.push(i);
  const imports = importLines(text);
  const found = new Map();
  for (const { is, match } of DEFINITIONS[lang] ?? []) {
    for (const m of code.matchAll(match)) {
      const at = m[1] ? m.index + m[0].lastIndexOf(m[1]) : m.index + m[0].length;
      const line = lastAtMost(newlines, at - 1) + 2;
      if (found.has(at) || imports.has(line)) continue;
      const end = endOf(code, at, is, lang, close);
      const open = ['function', 'member', 'block'].includes(is) ? code.indexOf('(', at) : -1;
      const params = open >= 0 && open < end ? text.slice(open + 1, close.get(open)).replace(/\s+/g, ' ').trim() : '';
      const name = m[1] ? text.slice(at, at + m[1].length).replace(/\s+/g, ' ') : path.basename(file).replace(/\.\w+$/, '');
      found.set(at, { name, at, from: m.index, end, line, params, doc: docOf(text, comments, strings, m.index, at, end, lang), body: text.slice(at, end) });
    }
  }
  return [...found.values()].sort((a, b) => a.at - b.at);
}

/** Calls whose quoted argument is the name of something new. In any other call a quoted word is a value. */
const GIVES_A_NAME = /define|register|declare|provide|install|component|directive|filter|helper|factory|service|mixin|macro|command|export|setattr|shortcode/i;

/**
 * Names in code that belong to no definition: [{ name, line }]. Left out, because they define nothing: imports
 * and the names they bring in, a member that is only used (`api.formatDate(x)`), and annotations. A name may
 * also be a string: `defineProperty(exports, "formatDate", ...)`. A re-export brings nothing in, it offers.
 */
export function leftovers({ lang, text }, tokens, defs) {
  const lines = text.split('\n');
  const imports = new Set([...importLines(text)].filter((n) => !/^\s*export\b/.test(lines[n - 1])));
  const code = tokens.filter((t) => t.kind !== 'comment');
  const brought = new Set(code.filter((t) => t.kind === 'name' && imports.has(t.line)).map((t) => t.text));
  const spans = defs.map((d) => [d.from, d.end]).sort((a, b) => a[0] - b[0])
    .reduce((all, s) => { const last = all.at(-1); if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]); else all.push([...s]); return all; }, []);
  const inside = (at) => { const s = spans[lastAtMost(spans, at, (x) => x[0])]; return Boolean(s) && at < s[1]; };
  const out = []; const calls = []; let note = 0; let depth = 0; // `note`: how many brackets of an annotation are open
  for (let i = 0; i < code.length; i += 1) {
    const t = code[i]; const before = code[i - 1]?.text; const next = code[i + 1]?.text;
    if (note) { if ('([{'.includes(t.text)) note += 1; else if (')]}'.includes(t.text)) note -= 1; continue; }
    if (t.text === '{') depth += 1; else if (t.text === '}') depth -= 1;
    if ((t.text === '#' && lang === 'rust') || (t.text === '[' && lang === 'csharp' && code[i - 1]?.line !== t.line)) { note = lang === 'rust' ? 0 : 1; if (lang === 'rust' && next === '[') { note = 1; i += 1; } continue; }
    if (t.text === '(') calls.push(before ?? ''); else if (t.text === ')') calls.pop();
    const assigned = before === '[' && next === ']' && code[i + 2]?.text === '=' && code[i + 3]?.text !== '='; // table["name"] = ...
    const quoted = t.kind === 'string' && (next === ':' || assigned || GIVES_A_NAME.test(calls.at(-1) ?? '')) ? /^["'`]([\p{L}_$][\p{L}\p{N}_$-]*)["'`]$/u.exec(t.text)?.[1] : null;
    if (quoted && lang !== 'css' && !inside(t.at)) { out.push({ name: quoted, line: t.line }); continue; }
    if (t.kind !== 'name' || imports.has(t.line) || inside(t.at) || brought.has(t.text)) continue;
    if (before === '@' && lang !== 'css') { if (next === '(') { note = 1; i += 1; } continue; }
    if (before === '.' && (next !== '=' || code[i + 2]?.text === '=')) continue;
    if (lang === 'css' && depth > 0) continue; // the names of CSS itself: color, display
    out.push({ name: t.text, line: t.line });
  }
  return out;
}
