/**
 * Import statements of Python and Java, read from text whose comments and strings were blanked. As
 * for JavaScript, this is a pattern and not a parse: it says what a statement names, and resolve.mjs
 * says whether one file of the tree is that name.
 */

const MAX_RECORDS = 5000;

/**
 * `src` with the inside of every comment and string replaced by spaces, line ends kept, so that a
 * position still has its line. One pass. `{ error }` when a block never closes; `partial` when a line was not
 * read to its end.
 */
export function blank(src, { comment, block = null }) {
  const out = [];
  let i = 0;
  let partial = null; // the first line with a quote that never closes: what follows on it was not read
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
      if (!triple && src[j] !== close) partial ??= src.slice(0, i).split('\n').length;
      keep(Math.min(src.length, j + (src.startsWith(close, j) ? close.length : 0)));
    } else {
      out.push(c);
      i += 1;
    }
  }
  return { text: out.join(''), partial: partial === null ? {} : { partial: `line ${partial}: a string that never ends` } };
}

const NAME = '[\\p{L}_$][\\p{L}\\p{N}\\p{M}_$]*';
const DOTTED = new RegExp(`^${NAME}(?:\\.${NAME})*$`, 'u');
const ONE_NAME = new RegExp(`^${NAME}$`, 'u');
/** A statement longer than this is not read. */
const MAX_STATEMENT = 20_000;
/** A path is not longer than this, so a longer Java name is no file. */
const MAX_NAME = 1000;

/** Statements over several lines, joined: an open bracket or a final backslash continues a line. */
function* pythonStatements(text) {
  let depth = 0;
  let held = [];
  let at = 0;
  for (const [n, line] of text.split('\n').entries()) {
    if (!held.length) at = n + 1;
    const follows = line.endsWith('\\');
    held.push(follows ? line.slice(0, -1) : line);
    for (const c of line) { if ('([{'.includes(c)) depth += 1; else if (')]}'.includes(c)) depth = Math.max(0, depth - 1); }
    if (depth > 0 || follows) continue;
    for (const part of held.join(' ').split(';')) yield { text: part, line: at };
    held = [];
  }
  if (held.some((l) => l.trim())) yield { text: null, line: at };
}

const nameOf = (item) => item.trim().split(' as ')[0].trim();
const BLOCK = /^(?:async|if|else|elif|try|except|finally|with|for|while|def|class|match|case) ?\b/;

/** One statement that starts with `import` or `from`: `{ level, module, names }` for each module, or null when it is not understood. */
function pythonImport(statement) {
  const s = statement.replace(/^lazy (?=import |from\b)/, ''); // PEP 810, Python 3.15
  const plain = /^import (.*)$/.exec(s);
  if (plain) {
    const modules = plain[1].replace(/ ?\. ?/g, '.').split(',').map(nameOf);
    return modules.every((m) => DOTTED.test(m)) ? modules.map((module) => ({ level: 0, module, names: null })) : null;
  }
  const from = /^from ?(\.*) ?((?:[^\s.()][^\s()]*)?) ?\bimport(?=[ (*])(.*)$/u.exec(s.replace(/ ?\. ?/g, '.'));
  if (!from || (from[2] ? !DOTTED.test(from[2]) : !from[1])) return null;
  const names = from[3].replace(/[()]/g, ' ').split(',').map(nameOf).filter(Boolean);
  return names.length && names.every((n) => n === '*' || ONE_NAME.test(n)) ? [{ level: from[1].length, module: from[2], names }] : null;
}

/** The statement a one-line block holds after its colon: `if x: import y`, `def f(a: int): import y`. */
function afterColon(s) {
  let depth = 0;
  for (let i = 0; i < s.length; i += 1) {
    if ('([{'.includes(s[i])) depth += 1;
    else if (')]}'.includes(s[i])) depth -= 1;
    else if (s[i] === ':' && depth === 0 && /^ ?(?:lazy )?(?:import|from)\b/.test(s.slice(i + 1, i + 20))) return s.slice(i + 1).trim();
  }
  return null;
}

/**
 * `import a.b, c as d` and `from ..a import x, (y)`: `{ level, module, names, line }`, names null for a plain import.
 * A statement that holds the word `import` and is not one of these is `{ unread, line }`.
 */
export function pythonImports(source, rel, check) {
  const blanked = blank(source.replace(/\r\n?/g, '\n'), { comment: '#' });
  if (blanked.error) return blanked;
  const found = [];
  let names = 0;
  let turn = 0;
  for (const { text, line } of pythonStatements(blanked.text)) {
    if ((turn += 1) % 256 === 0) check?.();
    if (text === null) return { error: 'a bracket or a line that never ends' };
    if (!/\bimport\b/.test(text)) continue;
    if (text.length > MAX_STATEMENT) return { error: `a statement of more than ${MAX_STATEMENT} characters names imports` };
    // One space for each run of spaces, so that no pattern below has two ways to read one.
    const s = text.replace(/\s+/g, ' ').trim();
    const read = pythonImport((BLOCK.test(s) ? afterColon(s) : null) ?? s);
    for (const i of read ?? [{ unread: true }]) { found.push({ ...i, line }); names += 1 + (i.names?.length ?? 0); }
    if (names > MAX_RECORDS) return { error: `more than ${MAX_RECORDS} imports` };
  }
  return { python: found, ...blanked.partial };
}

/**
 * `import a.b.C;`, `import static a.b.C.m;` and `import a.b.*;`: `{ name, isStatic, line }`. The word is reserved in
 * Java, so every other use of it is `{ unread, line }`; `import module` (Java 25) names no file. `home` is the package
 * the file declares, null when it declares none.
 */
export function javaImports(source, rel, check) {
  const blanked = blank(source.replace(/\r\n?/g, '\n'), { comment: '//', block: ['/*', '*/'] });
  if (blanked.error) return blanked;
  const { text } = blanked;
  const found = [];
  let line = 1;
  let at = 0;
  let end = -1;
  for (const m of text.matchAll(/(?<![\p{L}\p{N}_$.])import(?![\p{L}\p{N}_$])/gu)) {
    check?.();
    for (; at < m.index; at += 1) if (text[at] === '\n') line += 1;
    if (end !== Infinity && end < m.index) end = text.indexOf(';', m.index);
    if (end === -1) end = Infinity; // none is left: do not look again
    const s = end - m.index > 2000 ? '' : text.slice(m.index + 'import'.length, end).replace(/\s+/g, ' ').replace(/ ?\. ?/g, '.').trim();
    const [, isStatic, name] = /^(static )?(\S+)$/.exec(s) ?? [];
    if (name !== undefined && name.length <= MAX_NAME && DOTTED.test(name.replace(/\.\*$/, ''))) found.push({ name, isStatic: isStatic !== undefined, line });
    else if (!/^module (?:java|jdk)\./.test(s)) found.push({ unread: true, line });
    if (found.length > MAX_RECORDS) return { error: `more than ${MAX_RECORDS} imports` };
  }
  const home = /^\s{0,1000}(?:@[^;]{0,2000}\s)?package\s{1,20}([^\s;]{1,500})\s{0,20};/.exec(text.slice(0, text.indexOf(';') + 1).trimStart())?.[1] ?? null;
  return { java: found, home: home !== null && DOTTED.test(home) ? home : null, ...blanked.partial };
}
