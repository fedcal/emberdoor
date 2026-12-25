/**
 * The reader of documents. A document may be written by a stranger or by a model: it gives a tree of a few known
 * elements, or a refusal. It never gives HTML, never something to run, never a picture to fetch.
 *
 * Blocks: `heading { level, id, mark, children }`, `paragraph { mark, children }`,
 * `list { ordered, start, tight, items: [{ checked, blocks }] }`, `quote { blocks }`,
 * `code { mark, language, text }`, `table { mark, align, head, rows }`, where a cell is a list of inline nodes.
 * Inline: `text { text, strong?, emphasis?, struck? }`, `code { text }`, `break`,
 * `link { kind, address, host?, differs?, children }` with a kind of links.mjs.
 *
 * Words of the document are only ever in `text`, `code` and `address`: what they say decides nothing.
 *
 * Unlike GitHub, on purpose: no picture, only its other words; no rule line; no HTML, so no `<details>`, `<sub>` or
 * link written as a tag; comments are left out and counted; footnotes, emoji names and names of people and issues are
 * shown as written; front matter is shown as code; a line of a table with too many cells keeps them in the last one;
 * a tag that is not HTML, or an element that never closes, stays in sight; only the common named entities are read;
 * titles and the words after the language of a fence are not shown, and are counted as `asides`.
 */
import { blocksOf } from './blocks.mjs';
import { pair } from './emphasis.mjs';
import { htmlBlocks } from './html.mjs';
import { inlineTokens } from './inline.mjs';
import { tabsAsSpaces } from './lines.mjs';
import { treeOf } from './tree.mjs';

/** In bytes for bytes, in characters for a text. */
export const LARGEST = 1024 * 1024;
export const BLOCKS = Object.freeze(['heading', 'paragraph', 'list', 'quote', 'code', 'table']);
export const INLINES = Object.freeze(['text', 'code', 'link', 'break']);

const refusal = (reason) => ({ ok: false, reason });

function textOf(input) {
  if (typeof input !== 'string' && !(input instanceof Uint8Array)) return refusal('not-text');
  if ((typeof input === 'string' ? input.length : input.byteLength) > LARGEST) return refusal('too-large');
  let text;
  try {
    text = typeof input === 'string' ? input : new TextDecoder('utf-8', { fatal: true }).decode(input);
  } catch {
    return refusal('not-utf8');
  }
  return { ok: true, text: text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n') };
}

/** YAML at the top is shown as it is written: GitHub makes a table of it. */
function frontMatter(lines) {
  const end = lines[0] === '---' ? lines.indexOf('---', 1) : -1;
  if (end === -1) return { head: [], rest: lines };
  return { head: [{ type: 'code', language: 'yaml', text: lines.slice(1, end).join('\n') }], rest: lines.slice(end + 1) };
}

function markdown(text, left) {
  const shared = { references: new Map(), used: new Set(), left };
  const { head, rest } = frontMatter(text.split('\n').map(tabsAsSpaces));
  const blocks = [...head, ...blocksOf(rest, shared)];
  const tree = treeOf(blocks, (raw) => inlineTokens(raw, shared), left);
  // A definition that no link uses is not shown anywhere: it is counted with the comments.
  left.comments += shared.references.size - shared.used.size;
  return tree;
}

/**
 * `{ ok: true, blocks, contents, left }`, or `{ ok: false, reason }` with `not-text`, `too-large`, `not-utf8`,
 * `format` or `unreadable`. `left` counts what is not in the tree as written.
 */
export function readDocument(input, { format = 'markdown' } = {}) {
  if (format !== 'markdown' && format !== 'html') return refusal('format');
  const read = textOf(input);
  if (!read.ok) return read;
  const left = { active: 0, html: 0, comments: 0, images: 0, links: 0, asides: 0, hidden: 0, deep: 0 };
  try {
    const tree = format === 'html' ? treeOf(htmlBlocks(read.text, left), pair, left) : markdown(read.text, left);
    return { ok: true, ...tree, left };
  } catch {
    // The page gets an answer whatever happens. The tests hold that no known input comes here.
    return refusal('unreadable');
  }
}
