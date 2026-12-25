/**
 * The one way out of the reader: what is not drawn as it was written is written down here, with its words, so that
 * nothing disappears in silence. `left` counts by kind, and `left.omitted` holds the pieces that had words.
 */
import { visible } from '../../plain.mjs';

/** A document with more blocks than this, list items and table rows included, is refused whole. */
export const MOST_BLOCKS = 20_000;

export const KINDS_LEFT = Object.freeze(['active', 'html', 'comments', 'images', 'links', 'rewritten', 'references', 'asides', 'numbers', 'marks', 'cut', 'hidden', 'deep']);

export const emptyLedger = () => ({ ...Object.fromEntries(KINDS_LEFT.map((kind) => [kind, 0])), omitted: [] });

/** A document with more pieces than this (texts, links, cells, pieces left out) is refused whole too. */
export const MOST_NODES = 100_000;

/** A limit was passed: `message` is the reason of the refusal. */
export class TooMany extends Error {}

export function leaveOut(left, kind, text = '') {
  left[kind] += 1;
  if (!/[\p{L}\p{N}]/u.test(text)) return;
  left.omitted.push({ kind, text: visible(text.replaceAll('\n', ' ')) });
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
