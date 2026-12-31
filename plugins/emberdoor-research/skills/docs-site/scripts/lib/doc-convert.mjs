/**
 * The converters of M137 and the measure that says nothing was lost (REQ-ADOPT-010, -015, -016). A
 * converter takes only the constructs of its table: anything else makes the whole document `outside`,
 * which leaves it as it is. Pure; no I/O.
 */
import { headingsOf, readDocument } from './markdown.mjs';

class Outside extends Error {
  constructor(construct, line) { super(construct); this.construct = construct; this.line = line; }
}
const outside = (construct, i) => { throw new Outside(construct, i + 1); };

/** The published list of reStructuredText constructs. The reference page is printed from this table. */
export const RST_CONSTRUCTS = Object.freeze([
  ['section', 'Section title with an underline, or an overline and underline, to a `#` heading'],
  ['paragraph', 'Paragraph'],
  ['bullet-list', 'Flat bullet list (`-`, `*`, `+`)'],
  ['numbered-list', 'Flat list numbered with digits and a period'],
  ['literal-block', 'Literal block after `::`, to a fenced block'],
  ['code-directive', '`.. code-block::`, `.. code::`, `.. sourcecode::` with no option, to a fenced block'],
  ['image', '`.. image::` with no option but `:alt:`, to an image'],
  ['emphasis', 'Emphasis and strong emphasis'],
  ['inline-literal', 'Inline literal in two backticks, to inline code'],
  ['external-link', 'External link written `` `text <address>`_ ``, to a link'],
]);

/** One line of running text; `i` is its index, for the message. */
function inline(text, i) {
  const kept = [];
  const keep = (s) => `\u0000${kept.push(s) - 1}\u0000`;
  let rest = text
    .replace(/``([^`]+)``/g, (_, code) => keep(`\`${code}\``))
    .replace(/(?<![`\w])`([^`<>]+?) <([^\s<>`]+)>`__?(?!\w)/g, (_, label, url) => keep(`[${label}](${url})`))
    .replace(/(?<![\w*])(\*\*?)(?=[^\s*])([^*]*[^\s*])\1(?![\w*])/g, (m) => keep(m));
  const bad = /`|<|\[|\]|\||\\|\*|(?<=[\p{L}\p{N}])_(?![\p{L}\p{N}_])|__|~~|&#?\w+;/u.exec(rest);
  if (bad) outside(`the character \`${bad[0]}\` in running text`, i);
  // Two passes: a literal inside a link label was kept first.
  for (let n = 0; n < 2; n += 1) rest = rest.replace(/\u0000(\d+)\u0000/g, (_, k) => kept[Number(k)]);
  return rest;
}

const ADORNMENT = /^([!-/:-@[-`{-~])\1*\s*$/;
const BULLET = /^([-*+]|\d+\.)( +)(\S.*)$/;
const indentOf = (line) => line.length - line.trimStart().length;

/** The indented block that starts at `from`, after blank lines: `{ body, next, at }`, body dedented. */
function indented(lines, from) {
  let at = from;
  while (at < lines.length && lines[at].trim() === '') at += 1;
  let end = at;
  while (end < lines.length && (lines[end].trim() === '' || indentOf(lines[end]) > 0)) end += 1;
  let last = end;
  while (last > at && lines[last - 1].trim() === '') last -= 1;
  const block = lines.slice(at, last);
  const margin = Math.min(...block.filter((l) => l.trim()).map(indentOf));
  return { body: block.map((l) => l.slice(margin)), next: end, at };
}

const fenced = (body, lang) => {
  const longest = Math.max(2, ...body.flatMap((l) => (l.match(/`+/g) ?? []).map((m) => m.length)));
  const fence = '`'.repeat(longest + 1);
  return [`${fence}${lang}`, ...body, fence];
};

function rstDirective(lines, i, out, consumed) {
  const [, name, arg] = /^\.\. ([a-z-]+)::\s*(.*)$/.exec(lines[i]) ?? outside('a comment, a target or another `..` block', i);
  const drop = (line, text) => consumed.push({ line: line + 1, words: text.match(/[\p{L}\p{N}]+/gu) ?? [] });
  if (['code-block', 'code', 'sourcecode'].includes(name)) {
    if (!/^[\w+-]*$/.test(arg)) outside(`the argument of \`.. ${name}::\``, i);
    const block = indented(lines, i + 1);
    if (!block.body.length || /^:[\w-]+:/.test(block.body[0])) outside(`\`.. ${name}::\` with an option or no body`, i);
    drop(i, name);
    out.push(...fenced(block.body, arg), '');
    return block.next;
  }
  if (name !== 'image') outside(`directive \`.. ${name}::\``, i);
  drop(i, name);
  let alt = '';
  let at = i + 1;
  for (; at < lines.length && indentOf(lines[at]) > 0 && lines[at].trim(); at += 1) {
    alt = /^\s+:alt: ([^[\]]*)$/.exec(lines[at])?.[1] ?? outside('an option of `.. image::`', at);
    drop(at, 'alt');
  }
  out.push(`![${alt}](${arg})`, '');
  return at;
}

function rstList(lines, i, out) {
  let at = i;
  while (at < lines.length) {
    const item = BULLET.exec(lines[at]);
    if (!item) break;
    const margin = item[1].length + item[2].length;
    out.push(`${item[1]} ${inline(item[3], at)}`);
    for (at += 1; at < lines.length && lines[at].trim() && indentOf(lines[at]) > 0; at += 1) {
      if (indentOf(lines[at]) !== margin || BULLET.test(lines[at].trim())) outside('a nested list or a block inside a list item', at);
      out.push(`${' '.repeat(margin)}${inline(lines[at].trim(), at)}`);
    }
    let next = at;
    while (next < lines.length && lines[next].trim() === '') next += 1;
    if (next < lines.length && indentOf(lines[next]) > 0) outside('a nested list or a block inside a list item', next);
    if (!BULLET.test(lines[next] ?? '')) break;
    if (next > at) out.push('');
    at = next;
  }
  out.push('');
  return at;
}

function rstParagraph(lines, i, out) {
  let at = i;
  while (at < lines.length && lines[at].trim() && indentOf(lines[at]) === 0) at += 1;
  if (at < lines.length && lines[at].trim()) outside('an indented line inside a paragraph (a definition list)', at);
  const body = lines.slice(i, at);
  const literal = body.at(-1).trimEnd().endsWith('::');
  if (literal) {
    const tail = body.at(-1).trimEnd().slice(0, -2);
    body[body.length - 1] = tail === '' ? '' : /\s$/.test(tail) ? tail.trimEnd() : `${tail}:`;
  }
  body.forEach((line, k) => {
    if (!line) return;
    if (/^(\(?[A-Za-z0-9#]{1,3}\)|[A-Za-z#]\.)\s/.test(line)) outside('a list numbered in another way than digits and a period', i + k);
    if (/^([#>=|]|~~~|\+[-=]|[=-]{2,})/.test(line)) outside('a line that starts like a table, a quote or a heading', i + k);
    out.push(inline(line.trimEnd(), i + k));
  });
  if (body.some(Boolean)) out.push('');
  if (!literal) return at;
  const block = indented(lines, at);
  if (!block.body.length || block.at === at) outside('`::` with no indented block after a blank line', at - 1);
  out.push(...fenced(block.body, ''), '');
  return block.next;
}

/** reStructuredText to Markdown: `{ text, consumed }`; throws Outside for anything off the table. */
function rstToMarkdown(source) {
  const lines = source.replace(/^\uFEFF/, '').split(/\r?\n/);
  const tab = lines.findIndex((l) => l.includes('\t'));
  if (tab >= 0) outside('a tab', tab);
  const out = [];
  const consumed = [];
  const styles = [];
  const heading = (char, over, title, i) => {
    const key = `${char}${over}`;
    if (!styles.includes(key)) styles.push(key);
    if (styles.indexOf(key) > 5) outside('a seventh level of title', i);
    out.push(`${'#'.repeat(styles.indexOf(key) + 1)} ${inline(title.trim(), i)}`, '');
  };
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const next = lines[i + 1] ?? '';
    if (line.trim() === '') i += 1;
    else if (ADORNMENT.test(line) && line.trim().length > 2 && next.trim() && lines[i + 2]?.trimEnd() === line.trimEnd()) { heading(line[0], 'over', next, i + 1); i += 3; }
    else if (ADORNMENT.test(line) && line.trim().length > 3) outside('a transition or a table', i);
    else if (indentOf(line) > 0) outside('a block quote or a nested list', i);
    else if (ADORNMENT.test(next) && !ADORNMENT.test(line) && next.trimEnd().length >= line.trimEnd().length) { heading(next[0], '', line, i); i += 2; }
    else if (/^\.\.(\s|$)/.test(line)) i = rstDirective(lines, i, out, consumed);
    else if (/^:[^:]+:(\s|$)/.test(line)) outside('a field list', i);
    else if (BULLET.test(line)) i = rstList(lines, i, out);
    else i = rstParagraph(lines, i, out);
  }
  while (out.at(-1) === '') out.pop();
  return { text: out.length ? `${out.join('\n')}\n` : '', consumed };
}

/** Markdown headings written in the other style: `atx` (`#`) or `setext` (underlined, levels 1 and 2). */
export function restyleHeadings(source, style) {
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const lines = source.split(/\r?\n/);
  const views = readDocument(source);
  const blocks = views.blocks.split('\n');
  const edits = new Map();
  for (const { line } of headingsOf(views.blocks)) {
    const i = line - 1;
    const atx = /^ {0,3}(#{1,6})[ \t]+/.exec(blocks[i]);
    if (style === 'atx' && !atx) {
      if ((blocks[i - 1] ?? '').trim()) outside('a title written on more than one line', i);
      edits.set(i, [`${lines[i + 1].trim().startsWith('=') ? '#' : '##'} ${lines[i].trim()}`, 1]);
    } else if (style === 'setext' && atx && atx[1].length < 3) {
      const title = lines[i].replace(/^ {0,3}#{1,6}[ \t]+/, '').replace(/(?:[ \t]+#+)?[ \t]*$/, '');
      if (!title || (lines[i - 1] ?? '').trim()) outside('a heading that cannot be underlined where it is', i);
      edits.set(i, [`${title}\n${(atx[1].length === 1 ? '=' : '-').repeat(Math.max(3, title.length))}`, 0]);
    }
  }
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    const edit = edits.get(i);
    out.push(edit ? edit[0].replaceAll('\n', eol) : lines[i]);
    if (edit) i += edit[1];
  }
  return out.join(eol);
}

/** Which style most headings of a text have, or null with none. */
export function headingStyle(source) {
  const views = readDocument(source);
  const blocks = views.blocks.split('\n');
  const found = headingsOf(views.blocks).map(({ line }) => (/^ {0,3}#/.test(blocks[line - 1]) ? 'atx' : 'setext'));
  if (!found.length) return null;
  return found.filter((s) => s === 'atx').length * 2 >= found.length ? 'atx' : 'setext';
}

export const CONVERTERS = Object.freeze({ restructuredtext: rstToMarkdown });

/** `{ text, consumed }`, or `{ outside: { construct, line } }`. */
export function attempt(run) {
  try { return run(); } catch (e) {
    if (e instanceof Outside) return { outside: { construct: e.construct, line: e.line } };
    throw e;
  }
}

const MD_TARGET = /(\]\()\s*(<[^>\n]*>|(?:[^\s()]|\([^\s()]*\))+)((?:\s+"[^"\n]*")?\s*\))/g;
const RST_TARGET = /(`[^`<>]+ )<([^\s<>`]+)>(`__?)/g;
const IMAGE = /^(\.\. image::)[ \t]*(\S+)/;

/** `{ words: [[word, line]], targets }`: link targets are taken out of the text and listed apart. */
function measure(text, format) {
  const words = [];
  const targets = [];
  for (const [i, raw] of text.replace(/^\uFEFF/, '').split(/\r?\n/).entries()) {
    const take = (target) => targets.push(target.replace(/^<|>$/g, ''));
    let line = raw.replace(MD_TARGET, (_, a, target) => { take(target); return ']'; });
    if (format === 'restructuredtext') {
      line = line.replace(RST_TARGET, (_, a, target, b) => { take(target); return a + b; })
        .replace(IMAGE, (_, a, target) => { take(target); return a; });
    }
    for (const word of line.match(/[\p{L}\p{N}]+/gu) ?? []) words.push([word, i + 1]);
  }
  return { words, targets };
}

/** The code blocks of a text, each as one string. Read apart from the converter, so that it can judge it. */
export function codeBlocks(text, format) {
  const lines = text.split(/\r?\n/);
  const out = [];
  if (format === 'markdown') {
    let fence = null;
    for (const line of lines) {
      const mark = /^[ \t]*(`{3,}|~{3,})(.*)$/.exec(line);
      if (!fence && mark) { fence = mark[1]; out.push([]); } else if (fence && mark && mark[1].startsWith(fence) && !mark[2].trim()) fence = null;
      else if (fence) out.at(-1).push(line);
    }
    return out.map((b) => b.join('\n'));
  }
  for (let i = 0; i < lines.length; i += 1) {
    if (!/^\.\. (code-block|code|sourcecode)::/.test(lines[i]) && !(indentOf(lines[i]) === 0 && !lines[i].startsWith('..') && lines[i].trimEnd().endsWith('::'))) continue;
    const block = indented(lines, i + 1);
    out.push(block.body.join('\n'));
    i = block.next - 1;
  }
  return out;
}

const cells = (text) => text.split('\n').filter((l) => /^\s*\|/.test(l)).join('\n').split('|').length;

/**
 * What a conversion lost, added or changed, or null. Words are compared in order: every word of the
 * source is in the output or was consumed as markup at its line, and no other word is there.
 */
export function lossOf(source, { text, consumed }, format, retarget = (t) => t) {
  const before = measure(source, format);
  const after = measure(text, 'markdown');
  const used = consumed.map((c) => ({ line: c.line, words: [...c.words] }));
  const expected = before.words.filter(([word, line]) => {
    const c = used.find((x) => x.line === line && x.words[0] === word);
    if (c) c.words.shift();
    return !c;
  });
  const n = Math.max(expected.length, after.words.length);
  for (let i = 0; i < n; i += 1) {
    if (expected[i]?.[0] !== after.words[i]?.[0]) return { line: expected[i]?.[1] ?? source.split('\n').length, what: expected[i] ? `the word "${expected[i][0]}" is not in the output in its place` : 'the output has a word the source does not' };
  }
  if (JSON.stringify(codeBlocks(source, format)) !== JSON.stringify(codeBlocks(text, 'markdown'))) return { line: 1, what: 'a code block is not byte-identical' };
  if (JSON.stringify(before.targets.map(retarget)) !== JSON.stringify(after.targets)) return { line: 1, what: 'the links or images are not the same' };
  if (format === 'markdown' && cells(source) !== cells(text)) return { line: 1, what: 'the table cells are not the same in number' };
  return null;
}
