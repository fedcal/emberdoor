/**
 * The reader of documents. A document may be written by a stranger or by a model: it gives a tree of a few known
 * elements, or a refusal. It never gives HTML, never something to run, never a picture to fetch.
 *
 * Blocks: `heading { level, id, mark, children }`, `paragraph { mark, children }`,
 * `list { ordered, start, tight, items: [{ checked, blocks }] }`, `quote { blocks }`,
 * `code { mark, language, text }`, `table { mark, align, head, rows }`, where a cell is a list of inline nodes.
 * Inline: `text { text, strong?, emphasis?, struck? }`, `code { text, strong?, emphasis?, struck? }`, `break`,
 * `link { kind, address, host?, differs?, children }` with a kind of links.mjs. Texts of an HTML file may also be
 * `raised`, `lowered` or `inserted`.
 *
 * Words of the document are only ever in `text`, `code` and `address`: what they say decides nothing.
 *
 * Unlike GitHub, on purpose: a tag in Markdown is shown as it is written, and does nothing, but for the exact tag of
 * a line break; no picture, only its other words; no line across the page; footnotes, emoji names and names of people and
 * issues are shown as written; front matter is shown as code; a line of a table with too many cells keeps them in
 * the last one; only the common named entities are read. Comments, titles, the words after the language of a fence,
 * the addresses of pictures, the lines of definitions and those across the page are not in the blocks:
 * `left.omitted` lists them.
 */
import { shownWhole } from './check/whole.mjs';
import { html } from './html.mjs';
import { TooMany } from './ledger.mjs';
import { markdown } from './markdown.mjs';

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
    text = typeof input === 'string' ? input : new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(input);
  } catch {
    return refusal('not-utf8');
  }
  return { ok: true, text };
}

/** The parser of each format. A test hands `readWith` one with a mistake in it, to see the reader notice. */
export const PARSERS = Object.freeze({ markdown, html });

/**
 * Markdown is proven whole or refused, and nobody approves on it in the known cases where a link may lead elsewhere than on GitHub. An
 * HTML text is read as well as it can be, and nobody approves on it.
 */
const ANSWERS = {
  markdown(source, { pieces, warning, ...page }) {
    if (!shownWhole(source, pieces, page)) return refusal('not-shown-whole');
    return { ok: true, ...(warning ? { approvable: false, warning } : { approvable: true }), ...page };
  },
  html: (source, page) => ({ ok: true, approvable: false, warning: 'html-not-proven', ...page }),
};

/**
 * `{ ok: true, approvable, blocks, contents, left }`, or `{ ok: false, reason }` with `not-text`, `too-large`,
 * `not-utf8`, `format`, `too-many-blocks`, `too-many-nodes`, `not-shown-whole` or `unreadable`.
 *
 * `left` counts, by kind, what is not in the tree as written, and `left.omitted` holds its words: for Markdown every
 * piece, in order, with its place `from` and `to` in the source.
 * With `approvable: false` there is a `warning`, and the page must not offer to approve what it shows:
 * `html-not-proven`, words may be missing with nothing that says so. With the other two every word is there, but a link
 * may lead elsewhere on GitHub: `label-defined-twice`, its label stands before more than one address (labels.mjs);
 * `link-not-certain`, its label or its address has a form that readers do not take alike (labels.mjs, links.mjs).
 */
export function readWith(parsers, input, { format = 'markdown' } = {}) {
  if (format !== 'markdown' && format !== 'html') return refusal('format');
  const read = textOf(input);
  if (!read.ok) return read;
  try {
    return ANSWERS[format](read.text, parsers[format](read.text));
  } catch (error) {
    // The page gets an answer whatever happens. The tests hold that no known input ends as `unreadable`.
    return refusal(error instanceof TooMany ? error.message : 'unreadable');
  }
}

export const readDocument = (input, options) => readWith(PARSERS, input, options);
