/**
 * The one way out of the reader: what is not drawn as it was written is written down here, with its words, so that
 * nothing disappears in silence. `left` counts by kind, and `left.omitted` holds the pieces that had words.
 */
import { visible } from '../../plain.mjs';

/** A document with more blocks than this, list items and table rows included, is refused whole. */
export const MOST_BLOCKS = 20_000;

export const KINDS_LEFT = Object.freeze(['active', 'html', 'comments', 'images', 'links', 'rewritten', 'references', 'asides', 'numbers', 'marks', 'cut', 'hidden', 'deep', 'rules']);

export const emptyLedger = () => ({ ...Object.fromEntries(KINDS_LEFT.map((kind) => [kind, 0])), omitted: [] });

/** A document with more pieces than this (texts, links, cells, pieces left out) is refused whole too. */
export const MOST_NODES = 100_000;

/**
 * The same for the pieces of the source: signs, spaces and line ends too. The heaviest document of this repository
 * has about 97,000 of them in 1 MiB; one of nothing but signs would take several hundred MiB of memory.
 */
export const MOST_PIECES = 400_000;

/** A limit was passed: `message` is the reason of the refusal. */
export class TooMany extends Error {}

export function leaveOut(left, kind, text = '') {
  left[kind] += 1;
  if (!/[\p{L}\p{N}]/u.test(text)) return;
  left.omitted.push({ kind, text: visible(text.replaceAll('\n', ' ')) });
  if (left.omitted.length > MOST_NODES) throw new TooMany('too-many-nodes');
}

/** The same for a piece of a Markdown source: always listed, with its place, even when it holds no word. */
export function listPiece(left, kind, source, from, to) {
  left[kind] += 1;
  left.omitted.push({ kind, text: visible(source.slice(from, to).replace(/\r\n?|\n/g, ' ')), from, to });
  if (left.omitted.length > MOST_NODES) throw new TooMany('too-many-nodes');
}

/** A counter for one reading: it stops the reading as soon as there is too much. */
export function budget(most, reason) {
  let counted = 0;
  return (more = 1) => {
    counted += more;
    if (counted > most) throw new TooMany(reason);
  };
}
