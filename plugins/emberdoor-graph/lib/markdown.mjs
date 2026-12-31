/**
 * The Markdown reader of Emberdoor: headings, fenced code, links, anchors and masked text, line by line. Every
 * plugin that reads Markdown carries a copy of this file, kept equal by scripts/sync-shared.mjs.
 *
 * This is not a CommonMark parser. It blanks what must not be read (front matter, HTML comments,
 * code) with spaces, so every offset still maps to the original line, then matches what is left.
 */

const blank = (s) => s.replace(/[^\n]/g, ' ');

/** A fence may stand on the line of a list item or inside a quote. What follows is cut, not matched: a `$` makes it slow. */
const FENCE = /^[ \t]*((?:(?:[-*+]|\d{1,9}[.)])[ \t]+|>[ \t]*)*)(`{3,}|~{3,})/;

/** Is this line outside the quote or the list item that the block was opened in? The block ends there, closed or not. */
function leaves({ quoted, column }, line) {
  if (quoted) return !/^[ \t]*>/.test(line);
  const space = /^[ \t]*/.exec(line)[0];
  return column > 0 && space.length < column && !space.includes('\t') && space.length < line.trimEnd().length;
}

/**
 * One line further in a document. `fence` is the block that is open, or null at the start. Returns the one that is
 * open after the line, whether the line itself opens or closes it (`mark`), and what stands behind the mark (`info`).
 */
export function fenceStep(fence, line) {
  const m = FENCE.exec(line);
  const info = m ? line.slice(m[0].length).trim() : '';
  if (fence !== null && !leaves(fence, line)) {
    const closes = m !== null && m[2][0] === fence.char && m[2].length >= fence.size && !info;
    return { fence: closes ? null : fence, mark: closes, info: '' };
  }
  // Three backticks with another one behind them are inline code.
  if (!m || (m[2][0] === '`' && info.includes('`'))) return { fence: null, mark: false, info: '' };
  const column = m[1] && !m[1].includes('>') ? m[0].length - m[2].length : 0;
  return { fence: { char: m[2][0], size: m[2].length, quoted: m[1].includes('>'), column }, mark: true, info };
}

/** `{ level, text }` of a line that is a `#` heading, or null. Whether the line is inside a block is for the caller. */
export function headingOf(line) {
  const m = /^ {0,3}(#{1,6})(?=[ \t\r]|$)/.exec(line);
  if (!m) return null;
  const text = line.slice(m[0].length).trim();
  let end = text.length;
  while (text[end - 1] === '#') end -= 1;
  const closed = end < text.length && (end === 0 || /[ \t]/.test(text[end - 1]));
  return { level: m[1].length, text: closed ? text.slice(0, end).trim() : text };
}

/** Blanks fenced code blocks, including fences inside a list item or a block quote. */
function maskFences(text) {
  let open = null;
  return text.split('\n').map((line) => {
    const { fence, mark } = fenceStep(open, line);
    const inside = fence !== null || mark;
    open = fence;
    return inside ? blank(line) : line;
  }).join('\n');
}

const maskFrontMatter = (t) => t.replace(/^---\n[\s\S]*?\n---(?=\n|$)/, blank);
const maskComments = (t) => t.replace(/<!--[\s\S]*?-->/g, blank);
const maskInlineCode = (t) => t.replace(/(?<!`)(`+)(?!`)((?:(?!\n[ \t]*\n)[\s\S])*?)(?<!`)\1(?!`)/g, blank);

/** Returns the views of one document that the checks need. */
export function readDocument(source) {
  const raw = source.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const blocks = maskFences(maskFrontMatter(raw));
  const prose = maskComments(maskInlineCode(blocks));
  return { raw, blocks: maskComments(blocks), prose };
}

const INLINE_LINK = /\]\(\s*(<[^>\n]*>|(?:[^\s()<]|\([^\s()]*\))(?:[^\s()]|\([^\s()]*\))*)(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)/g;
const LINK_DEFINITION = /^ {0,3}\[(?!\^)[^\]\n]+\]:[ \t]*(<[^>\n]*>|\S+)/gm;

function lineCounter(text) {
  const starts = [0];
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
  return (offset) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= offset) lo = mid; else hi = mid - 1;
    }
    return lo + 1;
  };
}

/** Every inline link, image and link definition: { target, line }. */
export function linksOf(prose) {
  const lineAt = lineCounter(prose);
  return [INLINE_LINK, LINK_DEFINITION]
    .flatMap((re) => [...prose.matchAll(re)])
    .map((m) => ({ target: m[1].replace(/^<|>$/g, ''), line: lineAt(m.index) }))
    .sort((a, b) => a.line - b.line);
}

/** Blanks link targets, so that a retired term in a file name is not read as prose. */
export function maskLinkTargets(text) {
  const hide = (whole, target) => {
    const at = whole.lastIndexOf(target);
    return whole.slice(0, at) + blank(target) + whole.slice(at + target.length);
  };
  return text.replace(INLINE_LINK, hide).replace(LINK_DEFINITION, hide);
}

const plainText = (heading) => heading
  .replace(/!?\[([^\]]*)\](?:\([^)]*\)|\[[^\]]*\])/g, '$1')
  .replace(/<\/?[a-z][^>]*>/gi, '')
  .replace(/(\*{1,3})(\S(?:.*?\S)?)\1/g, '$2')
  .replace(/(?<![\p{L}\p{N}_])(_{1,2})(\S(?:.*?\S)?)\1(?![\p{L}\p{N}_])/gu, '$2');

/** Drops emoji variation selectors, which renderers keep or lose differently, on both sides. */
export const normaliseAnchor = (anchor) => anchor.replace(/[︎️‍]/g, '').normalize('NFC');

/** GitHub's heading slug. */
const slugOf = (heading) => normaliseAnchor(plainText(heading).trim().toLowerCase()
  .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '')
  .replace(/ /g, '-'));

/** Headings in order: { text, line }. ATX and setext. */
export function headingsOf(blocks) {
  const lines = blocks.split('\n');
  return lines.flatMap((line, i) => {
    const atx = headingOf(line);
    if (atx) return [{ text: atx.text, line: i + 1 }];
    const setext = /^ {0,3}(?:=+|-+)[ \t]*$/.test(lines[i + 1] ?? '') && /^ {0,3}[^\s>|#\-*+]/.test(line);
    return setext ? [{ text: line.trim(), line: i + 1 }] : [];
  });
}

/** Every fragment a link may name: heading slugs (with -1, -2 for repeats) and explicit ids. */
export function anchorsOf(blocks) {
  const repeats = new Map();
  const anchors = new Set();
  for (const { text } of headingsOf(blocks)) {
    const custom = /\s*\{#([^}\s]+)\}\s*$/.exec(text);
    if (custom) anchors.add(normaliseAnchor(custom[1]));
    const slug = slugOf(custom ? text.slice(0, custom.index) : text);
    let name = slug;
    while (anchors.has(name)) {
      repeats.set(slug, (repeats.get(slug) ?? 0) + 1);
      name = `${slug}-${repeats.get(slug)}`;
    }
    anchors.add(name);
  }
  for (const m of blocks.matchAll(/<[a-z][^>]*?\s(?:id|name)=["']([^"']+)["']/gi)) anchors.add(normaliseAnchor(m[1]));
  return anchors;
}

const ITEM = /^\s*(?:[-*+]|\d+[.)])\s+(.*)$/;

/**
 * The text in order, one entry for each heading, list item, paragraph and line of code:
 * `{ line, kind: 'heading'|'item'|'text'|'code', text, level }`. For a check that reads steps.
 */
export function blocksOf(source) {
  const out = [];
  let fence = null;
  let open = null;
  const add = (line, kind, words, level = 0) => { open = { line, kind, text: words.trim(), level }; out.push(open); };
  const text = source.replace(/^\uFEFF/, '').replace(/^---\r?\n[\s\S]*?\r?\n---(?=\r?\n|$)|<!--[\s\S]*?-->/g, blank);
  text.split(/\r?\n/).forEach((line, i) => {
    const step = fenceStep(fence, line);
    fence = step.fence;
    if (step.mark) { open = null; return; }
    if (fence) { if (line.trim() && !/^\s*#/.test(line)) add(i + 1, 'code', line); open = null; return; }
    const heading = headingOf(line);
    const item = ITEM.exec(line);
    if (!line.trim()) open = null;
    else if (heading) { add(i + 1, 'heading', heading.text, heading.level); open = null; } else if (item) add(i + 1, 'item', item[1]);
    else if (open) open.text += ` ${line.trim()}`;
    else add(i + 1, 'text', line);
  });
  return out;
}
