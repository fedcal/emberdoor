/**
 * The one way out of the reader: what is not drawn as it was written is written down here, with its words, so that
 * nothing disappears in silence. `left` counts by kind, and `left.omitted` holds the pieces that had words.
 */
import { visible } from '../../plain.mjs';

/** A document with more blocks than this, list items and table rows included, is refused whole. */
export const MOST_BLOCKS = 20_000;

export const KINDS_LEFT = Object.freeze(['active', 'html', 'comments', 'images', 'links', 'rewritten', 'references', 'asides', 'numbers', 'marks', 'cut', 'hidden', 'deep']);

export const emptyLedger = () => ({ ...Object.fromEntries(KINDS_LEFT.map((kind) => [kind, 0])), omitted: [] });

export function leaveOut(left, kind, text = '') {
  left[kind] += 1;
  if (/[\p{L}\p{N}]/u.test(text)) left.omitted.push({ kind, text: visible(text.replaceAll('\n', ' ')) });
}

export class TooManyBlocks extends Error {}

/** A counter of the blocks of one reading: it stops the reading as soon as there are too many. */
export function budget() {
  let blocks = 0;
  return (more = 1) => {
    blocks += more;
    if (blocks > MOST_BLOCKS) throw new TooManyBlocks();
  };
}
