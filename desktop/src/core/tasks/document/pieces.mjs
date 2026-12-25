/**
 * What the parser says of each character of the source: which piece it belongs to and what form the piece has. The
 * forms, and what is allowed in each, are in check/grammar.mjs, which believes nothing of what is said here.
 */
import { MOST_PIECES, TooMany } from './ledger.mjs';

export function claims() {
  const said = [];
  return {
    say(as, from, to, more) {
      const last = said.at(-1);
      // Two texts side by side are one piece.
      if (as === 'same' && last?.as === 'same' && last.to === from) said[said.length - 1] = { from: last.from, to, as };
      else said.push(more ? { from, to, as, ...more } : { from, to, as });
      if (said.length > MOST_PIECES) throw new TooMany('too-many-nodes');
    },
    place: () => said.length,
    /** Takes back one piece: a block that turned out to have nothing to draw. */
    drop: (place) => { said.splice(place, 1); },
    all: () => said,
  };
}

/**
 * The pieces in the order of the source, with white space in every hole. A word in a hole is not white space, and
 * the check refuses it.
 */
export function inOrder(said, length) {
  const sorted = [...said].sort((one, other) => one.from - other.from || one.to - other.to);
  const pieces = [];
  let at = 0;
  for (const piece of sorted) {
    // The sign of a quote before a line that goes on is part of the line end, which holds it already.
    if (piece.as === 'quote' && piece.to <= at) continue;
    if (piece.from > at) pieces.push({ from: at, to: piece.from, as: 'space' });
    pieces.push(piece);
    at = Math.max(at, piece.to);
  }
  return at < length ? [...pieces, { from: at, to: length, as: 'space' }] : pieces;
}
