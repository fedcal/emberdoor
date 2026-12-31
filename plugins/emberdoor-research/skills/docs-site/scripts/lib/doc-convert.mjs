/**
 * The converters, one for each format, the heading style of Markdown, and the measure that says
 * nothing was lost (ROADMAP M137, M138, REQ-ADOPT-010, -021). A converter takes only the constructs of
 * its table: anything else makes the whole document `outside`, which leaves it as it is. Pure; no I/O.
 */
import { headingsOf, readDocument } from './markdown.mjs';
import { Outside, outside, wordsIn } from './doc-shared.mjs';
import { RST_CONSTRUCTS, indentOf, indented, rstConverter } from './doc-rst.mjs';
import { HTML_PRE, MARKUP_CONVERTERS, MARKUP_TABLES } from './doc-markup.mjs';

export const TABLES = Object.freeze({ restructuredtext: RST_CONSTRUCTS, ...MARKUP_TABLES });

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
  return bom + out.join(eol);
}

/** Which style most headings of a text have, or null with none. */
export function headingStyle(source) {
  const views = readDocument(source);
  const blocks = views.blocks.split('\n');
  const found = headingsOf(views.blocks).map(({ line }) => (/^ {0,3}#/.test(blocks[line - 1]) ? 'atx' : 'setext'));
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

/** `{ words: [[word, line]], targets }`: link targets are taken out of the text and listed apart. */
function measure(text, format) {
  const words = [];
  const targets = [];
  const rules = linksIn(format);
  let source = text.replace(/^\uFEFF/, '');
  // A tag is markup and not a word; its line breaks stay, so that the numbers of the lines do.
  const lines = source.split(/\r?\n/);
  for (const [i, raw] of lines.entries()) {
    const found = [];
    let line = raw;
    for (const { re, take } of rules) line = line.replace(re, (...m) => { const [kept, target] = take(m); found.push([m.at(-2), target.replace(/^<|>$/g, '')]); return kept; });
    // The language of a preformatted block is written on the fence, so it is a word on both sides.
    if (format === 'html') line = line.replace(/<code class="language-([\w+-]+)">/g, ' $1 ').replace(/<[^>]*>/g, ' ');
    targets.push(...found.sort((a, b) => a[0] - b[0]).map((f) => f[1]));
    for (const word of wordsIn(line)) words.push([word, i + 1]);
  }
  return { words, targets };
}

/** The code blocks of a text, each as one string, found by the lines that open and close them. */
export function codeBlocks(text, format) {
  if (format === 'html') return [...text.matchAll(HTML_PRE)].map((m) => m[2].replace(/\r/g, ''));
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
