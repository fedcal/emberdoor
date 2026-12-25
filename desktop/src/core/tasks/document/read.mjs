/**
 * The reader of documents. A document may be written by a stranger or by a model: it gives a tree of a few known
 * elements, or a refusal. It never gives HTML, never something to run, never a picture to fetch.
 *
 * Blocks: `heading { level, id, mark, children }`, `paragraph { mark, children }`,
 * `list { ordered, start, tight, items: [{ checked, blocks }] }`, `quote { blocks }`,
 * `code { mark, language, text }`, `table { mark, align, head, rows }`, where a cell is a list of inline nodes.
 * Inline: `text { text, strong?, emphasis?, struck?, raised?, lowered?, inserted? }`, `code { text }`, `break`,
 * `link { kind, address, host?, differs?, children }` with a kind of links.mjs.
 *
 * Words of the document are only ever in `text`, `code` and `address`: what they say decides nothing.
 *
 * Unlike GitHub, on purpose: no picture, only its other words; no rule line; no HTML, so no `<details>` or link
 * written as a tag, only the marks of the words; comments are left out and counted; footnotes, emoji names and names of people and issues are
 * shown as written; front matter is shown as code; a line of a table with too many cells keeps them in the last one;
 * a tag that is not HTML, or an element that never closes, stays in sight; only the common named entities are read;
 * titles and the words after the language of a fence are not shown, and are counted as `asides`.
 */
import { blocksOf } from './blocks.mjs';
import { pair } from './emphasis.mjs';
import { shownWhole } from './faithful.mjs';
import { htmlBlocks } from './html.mjs';
import { inlineTokens } from './inline.mjs';
import { budget, emptyLedger, leaveOut, MOST_BLOCKS, TooMany } from './ledger.mjs';
import { tabsAsSpaces } from './lines.mjs';
import { treeOf } from './tree.mjs';

/** In bytes for bytes, in characters for a text. */
export const LARGEST = 1024 * 1024;
export const BLOCKS = Object.freeze(['heading', 'paragraph', 'list', 'quote', 'code', 'table']);
export const INLINES = Object.freeze(['text', 'code', 'link', 'break']);
export { MOST_BLOCKS, MOST_NODES } from './ledger.mjs';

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

const blockBudget = () => budget(MOST_BLOCKS, 'too-many-blocks');

function markdown(text, left) {
  const shared = { references: new Map(), used: new Set(), definitions: [], left, count: blockBudget() };
  const { head, rest } = frontMatter(text.split('\n').map(tabsAsSpaces));
  const blocks = [...head, ...blocksOf(rest, shared)];
  const tree = treeOf(blocks, { tokens: (raw) => inlineTokens(raw, shared), left });
  // A definition that no link uses is as hidden as a comment: it is one of them.
  for (const { label, line, first } of shared.definitions) leaveOut(left, first && shared.used.has(label) ? 'references' : 'comments', line);
  return tree;
}

const html = (text, left) => treeOf(htmlBlocks(text, left, blockBudget()), { tokens: pair, left, goesOn: true });

/** The parser of each format. A test hands `readWith` one with a mistake in it, to see the reader notice. */
export const PARSERS = Object.freeze({ markdown, html });

/**
 * `{ ok: true, blocks, contents, left }`, or `{ ok: false, reason }` with `not-text`, `too-large`, `not-utf8`,
 * `format`, `too-many-blocks`, `too-many-nodes`, `not-shown-whole` or `unreadable`. `left` counts, by kind, what is
 * not in the tree as written, and `left.omitted` holds its words. Each reading is checked (faithful.mjs): when a
 * letter or digit of the document is in neither, the answer is `not-shown-whole`, and nobody approves on it.
 */
export function readWith(parsers, input, { format = 'markdown' } = {}) {
  if (format !== 'markdown' && format !== 'html') return refusal('format');
  const read = textOf(input);
  if (!read.ok) return read;
  const left = emptyLedger();
  try {
    const tree = parsers[format](read.text, left);
    return shownWhole(read.text, tree.blocks, left) ? { ok: true, ...tree, left } : refusal('not-shown-whole');
  } catch (error) {
    // The page gets an answer whatever happens. The tests hold that no known input ends as `unreadable`.
    return refusal(error instanceof TooMany ? error.message : 'unreadable');
  }
}

export const readDocument = (input, options) => readWith(PARSERS, input, options);
