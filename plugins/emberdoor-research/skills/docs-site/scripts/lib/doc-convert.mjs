/**
 * The converters, one for each format, the heading style of Markdown, and the measure that says
 * nothing was lost (ROADMAP M137, M138, REQ-ADOPT-010, -021). A converter takes only the constructs of
 * its table: anything else makes the whole document `outside`, which leaves it as it is. Pure; no I/O.
 */
import { fenceStep, headingOf, headingsOf, readDocument } from './markdown.mjs';
import { literalUnderscores } from './doc-emphasis.mjs';
import { Outside, outside, wordsIn } from './doc-shared.mjs';
import { RST_CONSTRUCTS, indentOf, indented, rstConverter } from './doc-rst.mjs';
import { HTML_PRE, MARKUP_CONVERTERS, MARKUP_TABLES } from './doc-markup.mjs';

export const TABLES = Object.freeze({ restructuredtext: RST_CONSTRUCTS, ...MARKUP_TABLES });

/** A definition, an indented line, a list item, markup or a table row: the reader takes it as a title. */
const OTHER_MARKUP = /^ {0,3}(\[[^\]]*\]:|\[\^|\d+[.)](\s|$)|[-*+](\s|$)|>|<|\||([-*_][ \t]*){3,}$|=+[ \t]*$)|^( {4}|\t)/;
const notATitle = (line) => OTHER_MARKUP.test(line) || headingOf(line) !== null || fenceStep(null, line).mark;

/** Markdown headings written in the other style: `atx` (`#`) or `setext` (underlined, levels 1 and 2). */
export function restyleHeadings(marked, style) {
  // A byte order mark is put back where it was: trimming a first line would drop it.
  const bom = marked.startsWith('\uFEFF') ? '\uFEFF' : '';
  const source = marked.slice(bom.length);
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const lines = source.split(/\r?\n/);
  const views = readDocument(source);
  const blocks = views.blocks.split('\n');
  const edits = new Map();
  for (const { line } of headingsOf(views.blocks)) {
    const i = line - 1;
    const atx = headingOf(blocks[i]);
    if (style === 'atx' && !atx) {
      if ((blocks[i - 1] ?? '').trim()) outside('a title written on more than one line', i);
      if (notATitle(lines[i])) outside('a line of dashes under something that is not a title', i);
      if (/(^|[ \t])#+[ \t]*$/.test(lines[i])) outside('a title that ends in `#`, which this style would hide', i);
      edits.set(i, [`${lines[i + 1].trim().startsWith('=') ? '#' : '##'} ${lines[i].trim()}`, 1]);
    } else if (style === 'setext' && atx && atx.level < 3) {
      const title = headingOf(lines[i]).text;
      if (!title || notATitle(title) || (lines[i - 1] ?? '').trim()) outside('a heading that cannot be underlined where it is', i);
      edits.set(i, [`${title}\n${(atx.level === 1 ? '=' : '-').repeat(Math.max(3, title.length))}`, 0]);
    }
  }
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    const edit = edits.get(i);
    out.push(edit ? edit[0].replaceAll('\n', eol) : lines[i]);
    if (edit) i += edit[1];
  }
  return bom + out.join(eol);
}

/** Which style most headings of a text have, or null with none. */
export function headingStyle(source) {
  const views = readDocument(source);
  const blocks = views.blocks.split('\n');
  const found = headingsOf(views.blocks).map(({ line }) => (headingOf(blocks[line - 1]) ? 'atx' : 'setext'));
  if (!found.length) return null;
  return found.filter((s) => s === 'atx').length * 2 >= found.length ? 'atx' : 'setext';
}

export const CONVERTERS = Object.freeze({ restructuredtext: rstConverter(), ...MARKUP_CONVERTERS });

/** `{ text, consumed }`, or `{ outside: { construct, line } }`. */
export function attempt(run) {
  try { return run(); } catch (e) {
    if (e instanceof Outside) return { outside: { construct: e.construct, line: e.line } };
    throw e;
  }
}

const MD_TARGET = /(\]\()\s*(<[^>\n]*>|(?:[^\s()]|\([^\s()]*\))+)((?:\s+"[^"\n]*")?\s*\))/g;
const RST_IMAGE = /^(\.\. image::)[ \t]*(\S+)/g;

/** The patterns of one format that hold a link: `{ re, take(match) => [kept, target] }`. */
function linksIn(format) {
  if (format === 'markdown') return [{ re: MD_TARGET, take: (m) => [']', m[2]] }];
  if (format === 'html') return [{ re: /<a href="([^"]+)">/g, take: (m) => [' ', m[1]] }, { re: /<img src="([^"]+)"(?: alt="([^"]*)")?\s*\/?>/g, take: (m) => [` ${m[2] ?? ''} `, m[1]] }];
  const rows = TABLES[format].filter((c) => c.link).map((c) => ({ re: new RegExp((c.inline ?? c.line).source, 'g'), take: (m) => [`${m[c.link.label]}`, m[c.link.target].replace(/^file:/, '')] }));
  const md = { re: MD_TARGET, take: (m) => [']', m[2]] };
  return format === 'restructuredtext' ? [md, ...rows, { re: RST_IMAGE, take: (m) => [m[1], m[2]] }] : rows;
}

/**
 * A line-by-line replacement that leaves code alone: a match is taken only where the reader's mask
 * of the prose still shows it. `replace` gives the new text for a match.
 */
export function outsideCode(text, re, replace) {
  const masked = readDocument(text).prose.split('\n');
  return text.split('\n').map((line, i) => line.replace(re, (...m) => {
    const at = m.at(-2);
    // The mask drops a byte order mark, so the first line sits one place earlier there.
    const shown = masked[i]?.slice(at - (i === 0 && line.startsWith('\uFEFF') ? 1 : 0));
    return shown?.startsWith(m[1] ?? m[0]) ? replace(...m) : m[0];
  })).join('\n');
}

/** Inline code as each format writes it; what is between the marks has to arrive byte for byte. */
const INLINE_CODE = {
  markdown: /(?<!`)`([^`\n]+)`(?!`)/g, restructuredtext: /``([^`\n]+)``/g, asciidoc: /(?<!`)`([^`\n]+)`(?!`)/g,
  org: /(?<![\w=~])[=~]((?=\S)[^=~`\n]*[^\s=~`])[=~](?![\w=~])/g, mediawiki: null, html: /<code>([^<]*)<\/code>/g,
};

const withoutBlocks = (text) => text.replace(/^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?^[ \t]*\1[ \t]*$/gm, '');

function inlineCode(text, format) {
  const re = INLINE_CODE[format];
  if (!re) return [];
  const body = format === 'markdown' ? withoutBlocks(text) : format === 'html' ? text.replace(HTML_PRE, '') : text;
  return [...body.matchAll(re)].map((m) => m[1]);
}

/** The words a converter may call markup, and how a line that holds them looks. */
const MARKUP_WORDS = new Set(['code', 'block', 'sourcecode', 'image', 'alt', 'source', 'TITLE', 'BEGIN', 'SRC', 'END', 'link', 'syntaxhighlight', 'pre', 'lang', 'list', 'table', 'header', 'rows', '1']);
const MARKUP_LINE = /^\s*(\.\. |:alt:|:header-rows:|\[source|#\+|<\/?(syntaxhighlight|pre)|image::)|link:/;

/** `\r\n`, `\n`, or null when a text has both or a carriage return alone. */
export function lineEnds(text) {
  const crlf = text.split('\r\n').length - 1;
  if (text.replaceAll('\r\n', '').includes('\r')) return null;
  if (!crlf) return '\n';
  return crlf === text.split('\n').length - 1 ? '\r\n' : null;
}

/** The code blocks of reStructuredText: `[{ body, from, next }]`, from the line under the one that opens each. */
function rstBlocks(lines) {
  const found = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (!/^\.\. (code-block|code|sourcecode)::/.test(lines[i]) && !(indentOf(lines[i]) === 0 && !lines[i].startsWith('..') && lines[i].trimEnd().endsWith('::'))) continue;
    const block = indented(lines, i + 1);
    found.push({ body: block.body, from: block.at, next: block.next });
    i = block.next - 1;
  }
  return found;
}
/** What looks like a link there is text, as it is in a fenced block. */
const rstCodeLines = (lines) => new Set(rstBlocks(lines).flatMap((b) => b.body.map((_, k) => b.from + k)));

/**
 * What no word shows: a sign of money, of arithmetic or of comparison, a percent, an arrow, an operator, and a number
 * written in parts, such as 3.5, .5 or 2026-01-05. An ASCII sign counts beside a digit, or between two words with a
 * space on both sides or on neither, because elsewhere it can be markup.
 */
const OPERATOR = String.raw`[!=<>:+*\/%&^|~-]=+>?|=[=>~]*|<-|<<|<|->|>>|>|&&?|[+%^~]`;
const SIGNS = new RegExp([
  String.raw`(?<=[\p{L}\p{N}\p{Pe}'"]\s)(?:${OPERATOR}|[-*\/])(?=\s+\S)`,
  String.raw`(?<=[\p{L}\p{N}\p{Pe}])(?:${OPERATOR})(?=[\p{L}\p{N}\p{Ps}])`,
  String.raw`(?<![\p{L}\p{N}])!(?=[\p{L}\p{N}(])`,
  String.raw`[^\P{S}$+<=>^${'`'}|~]|[$%\u2030]`,
  String.raw`\d+(?:[.,:\/'\u2013-]\d+)+`,
  String.raw`(?<![\p{L}\p{N}])[-+](?=\.?\d)`,
  String.raw`(?<![\p{L}\p{N}.])\.\d+`,
  String.raw`[<>]=?(?=\s?\d)|(?<=[^\s=]\s?)=(?=\s?\d)`,
].join('|'), 'gu');

/** `{ words: [[word, line]], signs: [[sign, line]], low: [[underscore, line]], targets }`: link targets are listed apart. */
function measure(text, format) {
  const words = [];
  const signs = [];
  const low = [];
  const targets = [];
  const rules = linksIn(format);
  let source = text.replace(/^\uFEFF/, '');
  // A tag is markup and not a word; its line breaks stay, so that the numbers of the lines do.
  const lines = source.split(/\r?\n/);
  const code = format === 'markdown' ? readDocument(source).prose.split('\n') : [];
  const inCode = format === 'restructuredtext' ? rstCodeLines(lines) : new Set();
  for (const [i, raw] of lines.entries()) {
    const found = [];
    let line = raw;
    for (const { re, take } of inCode.has(i) ? [] : rules) {
      const one = (...m) => { const [kept, target] = take(m); found.push([m.at(-2), target.replace(/^<|>$/g, '')]); return kept; };
      // In Markdown a link written inside code is text, so it stays among the words.
      line = line.replace(re, (...m) => (format !== 'markdown' || code[i]?.slice(m.at(-2)).startsWith(m[1]) ? one(...m) : m[0]));
    }
    // The language of a preformatted block is written on the fence, so it is a word on both sides.
    if (format === 'html') line = line.replace(/<code class="language-([\w+-]+)">/g, ' $1 ').replace(/<[^>]*>/g, ' ');
    targets.push(...found.sort((a, b) => a[0] - b[0]).map((f) => f[1]));
    for (const word of wordsIn(line)) words.push([word, i + 1]);
    // The mark of a quote is not a comparison.
    const said = /^ {0,3}>/.test(code[i] ?? '') ? line.replace(/^ {0,3}(> ?)+/, '') : line;
    for (const [sign] of said.matchAll(SIGNS)) signs.push([sign, i + 1]);
    if (code[i]?.trim()) for (const name of literalUnderscores(line)) low.push([name, i + 1]);
  }
  return { words, signs, low, targets };
}

/** The code blocks of a text, each as one string, found by the lines that open and close them. */
export function codeBlocks(text, format) {
  if (format === 'html') return [...text.matchAll(HTML_PRE)].map((m) => m[2].replace(/\r/g, ''));
  const lines = text.split(/\r?\n/);
  const out = [];
  if (format === 'markdown') {
    let fence = null;
    for (const line of lines) {
      const step = fenceStep(fence, line);
      fence = step.fence;
      if (step.mark && fence) out.push([]);
      else if (!step.mark && fence) out.at(-1).push(line);
    }
    return out.map((b) => b.join('\n'));
  }
  if (format !== 'restructuredtext') {
    const rows = TABLES[format].filter((c) => c.open);
    for (let i = 0; i < lines.length; i += 1) {
      const row = rows.find((c) => c.open.test(lines[i].trimEnd()));
      if (!row) continue;
      const start = row.then ? i + 1 : i;
      let end = start + 1;
      while (end < lines.length && !row.close.test(lines[end].trimEnd())) end += 1;
      out.push(lines.slice(start + 1, end).join('\n'));
      i = end;
    }
    return out;
  }
  return rstBlocks(lines).map((b) => b.body.join('\n'));
}

const cells = (text) => text.split('\n').filter((l) => /^\s*\|/.test(l)).join('\n').split('|').length;

/**
 * What a conversion lost, added or changed, or null. Words are compared in order: every word of the
 * source is in the output or was consumed as markup at its line, and no other word is there.
 */
export function lossOf(source, { text, consumed }, format, retarget = (t) => t) {
  const ends = lineEnds(source);
  if (ends === null || (text && lineEnds(text) !== ends)) return { line: 1, what: 'the line ends are not the same' };
  for (const c of consumed) {
    const line = source.split(/\r?\n/)[c.line - 1] ?? '';
    const word = c.words.find((w) => !MARKUP_WORDS.has(w) || !MARKUP_LINE.test(line));
    if (word !== undefined) return { line: c.line, what: `the word "${word}" was called markup and is not` };
  }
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
  for (let i = 0; i < Math.max(before.signs.length, after.signs.length); i += 1) {
    const [was, is] = [before.signs[i], after.signs[i]];
    if (was?.[0] !== is?.[0]) return { line: was?.[1] ?? source.split('\n').length, what: was ? `the sign or number "${was[0]}" is not in the output in its place` : `the output has a sign or number the source does not: "${is[0]}"` };
  }
  // Which underscore is a mark is known only in Markdown, so this holds from Markdown to Markdown.
  const gone = format === 'markdown' ? before.low.findIndex(([name], i) => name !== after.low[i]?.[0]) : -1;
  if (gone >= 0) return { line: before.low[gone][1], what: `the underscore of "${before.low[gone][0]}" is not in the output in its place` };
  if (JSON.stringify(codeBlocks(source, format)) !== JSON.stringify(codeBlocks(text, 'markdown'))) return { line: 1, what: 'a code block is not byte-identical' };
  if (JSON.stringify(inlineCode(source, format)) !== JSON.stringify(inlineCode(text, 'markdown')) && INLINE_CODE[format]) return { line: 1, what: 'inline code is not byte-identical' };
  if (JSON.stringify(before.targets.map(retarget)) !== JSON.stringify(after.targets)) return { line: 1, what: 'the links or images are not the same' };
  if (format === 'markdown' && cells(source) !== cells(text)) return { line: 1, what: 'the table cells are not the same in number' };
  return null;
}
