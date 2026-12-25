/**
 * The proof that a page shows a source whole, made at every reading and apart from the parser. It counts nothing:
 * a text that is shown twice pays for no other one.
 *
 * 1. The pieces tile the source: each begins where the one before it ends, from the first character to the last.
 * 2. Each piece is made of the characters that its form allows, and stands where it may (grammar.mjs, stream.mjs).
 * 3. What these pieces say in the order of the source is what the tree draws in the order of the page, entry by entry.
 * 4. What was left out is listed, piece by piece, with the characters that stand in the source.
 * 5. What the reader makes up (an address from a definition, the table of contents) is worked out again from its source.
 */
import { visible } from '../../../plain.mjs';
import { drawn, headingsIn } from './drawn.mjs';
import { meaning } from './grammar.mjs';
import { stream } from './stream.mjs';

const LONGEST = 2048;

export function tiles(source, pieces) {
  let at = 0;
  for (const { from, to } of pieces) {
    if (from !== at || !(to >= from)) return false;
    at = to;
  }
  return at === source.length;
}

/** The words of a piece left out, on one line, as they are listed. */
const listedAs = (characters) => visible(characters.replace(/\r\n?|\n/g, ' '));

function omittedWhole(source, pieces, left) {
  const gone = pieces.filter((piece) => piece.as === 'left');
  return gone.length === left.omitted.length && gone.every(({ from, to }, i) => {
    const entry = left.omitted[i];
    return entry.from === from && entry.to === to && left[entry.kind] > 0 && entry.text === listedAs(source.slice(from, to));
  });
}

/** Whether the piece left out that holds these places is there. They are in order, so the search halves them. */
function isListed(gone, { from, to }) {
  let [low, high] = [0, gone.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if (gone[middle].to < to) low = middle + 1;
    else high = middle;
  }
  return low < gone.length && gone[low].from <= from && gone[low].to >= to;
}

/** An address with its escapes and then its entities read. */
const readAs = (characters) => characters.replace(/\\([!-/:-@[-`{-~])/g, '$1').replace(/&(?:#\d{1,7}|#[xX][\da-fA-F]{1,6}|[A-Za-z]{2,8});/g, (one) => meaning(one) ?? one);

/** Whether these characters are this address. */
function writes(characters, { kind, address, host }) {
  if (kind === 'web') {
    try {
      const url = new URL(/^https?:/i.test(characters) ? characters : `http://${characters}`);
      return url.href === address && url.host === host;
    } catch {
      return false;
    }
  }
  const seen = visible(characters.slice(0, LONGEST));
  if (kind === 'mail') return address === characters || address === `mailto:${characters}`;
  return address === seen || (kind === 'refused' && address === visible(`http://${characters}`.slice(0, LONGEST)));
}

/** A link goes where the source says, and the characters that say it are in sight or listed. */
function leadsTo(source, gone, { to, shown, own }, link) {
  if (!to) return false;
  const characters = source.slice(to.from, to.to);
  if (characters === '') return link.address === '';
  if (to.from === shown.from && to.to === shown.to) {
    // As the words of the link, or as its address: then every character of it is there.
    return writes(characters, link) && (!own || link.address.toLowerCase().includes(characters.toLowerCase()));
  }
  // Its characters are listed as they are written; the link goes where they lead once escapes and entities are read.
  return !own && isListed(gone, to) && writes(readAs(characters), link);
}

function sameSpot(source, gone, wanted, got) {
  if (wanted.k !== got.k) return false;
  if (wanted.k === 'end') return leadsTo(source, gone, wanted, got.link);
  if (wanted.k === 'item' && wanted.number === 'listed') return got.number !== null;
  const keys = Object.keys(wanted);
  return keys.length === Object.keys(got).length && keys.every((key) => wanted[key] === got[key]);
}

function sameContents(blocks, contents) {
  const wanted = headingsIn(blocks);
  return wanted.length === contents.length && wanted.every((one, i) => one.id === contents[i].id && one.level === contents[i].level && one.text === contents[i].text);
}

/** `pieces` are `{ from, to, as }` in the order of the source; `blocks`, `contents` and `left` are what the page gets. */
export function shownWhole(source, pieces, { blocks, contents, left }) {
  if (!tiles(source, pieces) || !omittedWhole(source, pieces, left) || !sameContents(blocks, contents)) return false;
  const wanted = stream(source, pieces);
  const got = drawn(blocks);
  const gone = pieces.filter((piece) => piece.as === 'left');
  return wanted !== null && wanted.length === got.length && wanted.every((spot, i) => sameSpot(source, gone, spot, got[i]));
}
