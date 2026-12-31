/**
 * Import statements of Python and Java, read from text whose comments and strings were blanked. As
 * for JavaScript, this is a pattern and not a parse: it says what a statement names, and resolve.mjs
 * says whether one file of the tree is that name.
 */

const MAX_RECORDS = 5000;

/**
 * `src` with the inside of every comment and string replaced by spaces, line ends kept, so that a
 * position still has its line. One pass. `{ error }` when a block never closes.
 */
export function blank(src, { comment, block = null }) {
  const out = [];
  let i = 0;
  const keep = (to) => { for (; i < to; i += 1) out.push(src[i] === '\n' ? '\n' : ' '); };
  while (i < src.length) {
    const c = src[i];
    if (src.startsWith(comment, i)) {
      const end = src.indexOf('\n', i);
      keep(end === -1 ? src.length : end);
    } else if (block && src.startsWith(block[0], i)) {
      const end = src.indexOf(block[1], i + block[0].length);
      if (end === -1) return { error: 'unterminated comment' };
      keep(end + block[1].length);
    } else if (c === '"' || c === "'") {
      const triple = src.startsWith(c.repeat(3), i);
      const close = triple ? c.repeat(3) : c;
      let j = i + close.length;
      while (j < src.length && !src.startsWith(close, j) && (triple || src[j] !== '\n')) j += src[j] === '\\' ? 2 : 1;
      if (triple && j >= src.length) return { error: 'unterminated string' };
      keep(Math.min(src.length, j + (src.startsWith(close, j) ? close.length : 0)));
    } else {
      out.push(c);
      i += 1;
    }
  }
  return { text: out.join('') };
}

const MODULE = /^[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)*$/;

/** Statements over several lines, joined: an open bracket or a final backslash continues a line. */
function* pythonStatements(text) {
  let depth = 0;
  let held = '';
  let at = 0;
  for (const [n, raw] of text.split('\n').entries()) {
    const line = raw.replace(/\r$/, '');
    if (held === '') at = n + 1;
    const follows = line.endsWith('\\');
    held += ` ${follows ? line.slice(0, -1) : line}`;
    for (const c of line) { if ('([{'.includes(c)) depth += 1; else if (')]}'.includes(c)) depth = Math.max(0, depth - 1); }
    if (depth > 0 || follows) continue;
    for (const part of held.split(';')) yield { text: part.trim(), line: at };
    held = '';
  }
  if (held.trim()) yield { text: null, line: at };
}

const nameOf = (item) => item.trim().split(/\s+as\s+/)[0].trim();

/** `import a.b, c as d` and `from ..a import x, (y)`: `{ level, module, names, line }`, names null for a plain import. */
export function pythonImports(source) {
  const blanked = blank(source, { comment: '#' });
  if (blanked.error) return blanked;
  const found = [];
  for (const { text, line } of pythonStatements(blanked.text)) {
    if (text === null) return { error: 'a bracket or a line that never ends' };
    if (!/\bimport\b/.test(text)) continue;
    if (text.length > 20_000) return { error: 'a statement of more than 20000 characters names imports' };
    // `if x: import y` and `try: import y` hold the statement after a colon.
    const s = /^(?:if|else|elif|try|except|finally|with|for|while|def|class)\b[^:]{0,300}:\s*(.+)$/.exec(text)?.[1] ?? text.replace(/^lazy\s+(?=import\s|from\b)/, ''); // PEP 810, Python 3.15
    const from = /^from\s+(\.*)\s*([A-Za-z0-9_.]*)\s+import\s+(.+)$/.exec(s) ?? /^from\s*(\.+)([A-Za-z0-9_.]*)\s+import\s+(.+)$/.exec(s);
    if (from) {
      if (from[2] && !MODULE.test(from[2])) continue;
      const names = from[3].replace(/[()]/g, ' ').split(',').map(nameOf).filter((n) => n === '*' || /^[A-Za-z_][A-Za-z0-9_]*$/.test(n));
      found.push({ level: from[1].length, module: from[2], names, line });
    } else if (/^import\s/.test(s)) {
      for (const module of s.slice(6).split(',').map(nameOf)) if (MODULE.test(module)) found.push({ level: 0, module, names: null, line });
    }
    if (found.length > MAX_RECORDS) return { error: `more than ${MAX_RECORDS} imports` };
  }
  return { python: found };
}

/** `import a.b.C;`, `import static a.b.C.m;` and `import a.b.*;`: `{ name, isStatic, line }`. */
export function javaImports(source) {
  const blanked = blank(source, { comment: '//', block: ['/*', '*/'] });
  if (blanked.error) return blanked;
  const found = [];
  let line = 1;
  let at = 0;
  for (const m of blanked.text.matchAll(/(?<=^|[;\n])[ \t\r]{0,200}import[ \t]+(static[ \t]+)?([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*){0,60}(?:\.\*)?)[ \t]*;/g)) {
    for (; at < m.index; at += 1) if (blanked.text[at] === '\n') line += 1;
    found.push({ name: m[2], isStatic: m[1] !== undefined, line });
    if (found.length > MAX_RECORDS) return { error: `more than ${MAX_RECORDS} imports` };
  }
  return { java: found };
}
