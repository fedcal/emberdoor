/**
 * Whether a link may lead somewhere else than on GitHub, because its label is defined more than once. GitHub takes the
 * first definition, and it reads forms that blocks.mjs does not: with the address, the title or the label on more
 * lines, or indented under another definition. It also takes for words some that are read here. So nothing is guessed:
 * every place that looks like a definition counts, in code and in a comment too.
 */
import { labelOf } from './inline.mjs';

/** `[label]:` with nothing before it on its line but spaces and the signs of quotes and items. */
const LOOKS_DEFINED = /(?<=^|[\r\n])([ \t>*+\-\d.)]*)\[((?:[^[\]\\]|\\[^]){1,999})\]:/g;
/** A label over two lines in a quote has the signs of the quote inside. */
const oneLine = (label) => labelOf(label.replace(/[\r\n][ \t>]*/g, ' '));

/** `definitions` are those that were read: `{ label, from, written }`, `used` the labels of the links. */
export function definedTwice(source, { references, used, definitions }) {
  if (used.size === 0) return false;
  const another = (label, written) => used.has(label) && references.get(label).written !== written;
  if (definitions.some(({ label, written }) => another(label, written))) return true;
  const read = new Set(definitions.map(({ from }) => from));
  for (const { index, 1: before, 2: label } of source.matchAll(LOOKS_DEFINED)) {
    if (!read.has(index + before.length) && another(oneLine(label), null)) return true;
  }
  return false;
}
