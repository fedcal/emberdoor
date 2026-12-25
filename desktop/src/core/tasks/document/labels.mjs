/**
 * Whether a link may lead somewhere else than on GitHub because of its label. GitHub takes the first definition of a
 * label, and it reads forms that blocks.mjs does not: with the address, the title or the label on more lines, indented
 * under another definition, or in a footnote. It also takes for words some that are read here. So nothing is guessed:
 * every line that could be a definition counts, in code and in a comment too, and a label that stands in brackets
 * anywhere else counts as used, whatever this reader made of it. Only in a block of code it does not: no link is drawn
 * there that could lead elsewhere.
 */
import { labelOf } from './inline.mjs';

const LABEL = '\\[((?:[^[\\]\\\\]|\\\\[^]){1,999})\\]';
/** `[label]:` with nothing before it on its line but spaces and the signs of what may hold it: quotes, items, footnotes. */
const LOOKS_DEFINED = new RegExp(`(?<=^|[\\r\\n])((?:[ \\t>*+\\-\\d.)]|\\[\\^[^\\]\\r\\n]{1,999}\\]:)*)${LABEL}:`, 'g');
const BRACKETED = new RegExp(LABEL, 'g');
/** A label over two lines in a quote has the signs of the quote inside. */
const oneLine = (label) => labelOf(label.replace(/[\r\n][ \t>]*/g, ' '));

/** Whether a place is in a block of code. The places must be asked for in order. */
function codeIn(pieces) {
  const code = [];
  let inCode = false;
  for (const { as, type, from, to } of pieces) {
    if (as === 'block') inCode = type === 'code';
    else if (inCode && as === 'same') code.push({ from, to });
  }
  let near = 0;
  return (place) => {
    while (near < code.length && code[near].to <= place) near += 1;
    return near < code.length && code[near].from <= place;
  };
}

/** For each label, the addresses that were read for it, and the places of its lines that were not read. */
function claimed(text, start, definitions) {
  const claims = new Map();
  const claimOf = (label) => { if (!claims.has(label)) claims.set(label, { read: new Set(), unread: [] }); return claims.get(label); };
  for (const { label, written } of definitions) claimOf(label).read.add(written);
  const read = new Set(definitions.map(({ from }) => from));
  for (const { index, 1: before, 2: label } of text.matchAll(LOOKS_DEFINED)) {
    if (label[0] !== '^' && !read.has(start + index + before.length)) claimOf(oneLine(label)).unread.push(start + index + before.length);
  }
  return { claims, read };
}

/**
 * The warning, or nothing. `start` is where the text begins in the source, after the mark of the byte order, and
 * `definitions` are those that were read: `{ label, from, written }`. `pieces` are in the order of the source.
 */
export function labelWarning(source, start, pieces, definitions) {
  const text = source.slice(start);
  const { claims, read } = claimed(text, start, definitions);
  const doubtful = new Map([...claims].filter(([, claim]) => claim.unread.length > 0 || claim.read.size > 1));
  if (doubtful.size === 0) return null;
  const isCode = codeIn(pieces);
  let doubt = null;
  for (const { index, 1: label } of text.matchAll(BRACKETED)) {
    const place = start + index;
    const claim = read.has(place) || isCode(place) ? undefined : doubtful.get(oneLine(label));
    if (!claim) continue;
    if (claim.unread.length + claim.read.size > 1) return 'label-defined-twice';
    // The line that may define it is no use of it.
    if (claim.unread[0] !== place) doubt = 'link-not-certain';
  }
  return doubt;
}
