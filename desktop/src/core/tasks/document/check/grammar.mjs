/**
 * What each piece of the source may be made of: a closed list. The parser says "these characters are a bullet"; here
 * the characters themselves are looked at, and nothing else that the parser says is believed.
 *
 * Only four forms may hold a letter or a digit: a number of a list and a ticked box, which are then compared with the
 * drawn ones, an entity, whose value is compared with the drawn text, and the exact tag of a line break.
 * Nothing here comes from the parser. The names of the entities are data that both read.
 */
import { NAMED } from '../entities.mjs';

const EOL = '(?:\\r?\\n|\\r(?!\\n))';
/** Spaces that may go over the end of a line, with the signs of a quote at the start of the next. */
const SPACES = `[ \\t]*(?:${EOL}[ \\t>]*)*`;
/** The end of a link with no address. */
const NOWHERE = `\\(${SPACES}(?:<>${SPACES})?\\)`;
const whole = (pattern, flags = '') => new RegExp(`^(?:${pattern})$`, flags);

/** The forms that stand between blocks, or at the start of a line. After one of them no text goes on. */
export const BETWEEN = Object.freeze({
  space: /^[ \t\r\n]*$/,
  first: /^\ufeff$/,
  quote: /^>$/,
  bullet: /^[-+*]$/,
  number: /^[0-9]{1,9}[.)]$/,
  counted: /^[.)]$/,
  box: /^\[[ xX]\]$/,
  hash: /^#{1,6}$/,
  hashes: /^#+$/,
  underline: /^(?:=+|-+)$/,
  fence: /^(?:`{3,}|~{3,})$/,
  front: /^---$/,
  bar: /^\|$/,
  dashes: /^[ \t|:-]*-[ \t|:-]*$/,
});

/** The forms inside the words of one block. */
export const WITHIN = Object.freeze({
  same: /^[^\r\n]+$/,
  entity: /^&(?:#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6}|[A-Za-z]{2,8});$/,
  escape: /^\\$/,
  join: whole(` ?${EOL}[ \\t>]*`),
  break: whole(`(?: {2,}|\\\\)${EOL}[ \\t>]*|\\x3cbr ?/?>`, 'i'),
  on: /^(?:\*{1,2}|_{1,2}|~{1,2})$/,
  off: /^(?:\*{1,2}|_{1,2}|~{1,2})$/,
  tick: whole(`\`+(?: |${EOL}[ \\t>]*)?|(?: |${EOL}[ \\t>]*)?\`+`),
  open: /^(?:\[|<)?$/,
  to: whole(`\\](?:\\(${SPACES}(?:<(?:>${SPACES})?)?|\\[)`),
  address: /^[^\r\n]+$/,
  gap: whole(`>?${SPACES}`),
  close: whole(`>?${SPACES}\\)|\\](?:\\[\\]|${NOWHERE})?|>|`),
  picture: /^!\[$/,
  shut: whole(`>?${SPACES}\\)|\\](?:\\[\\]|${NOWHERE})?`),
  line: whole(`${EOL}[ \\t>]*`),
  pad: /^\t$/,
});

export const FORMS = Object.freeze({ ...BETWEEN, ...WITHIN, language: /^[\w+#.-]{1,30}$/, block: /^$/, left: /^[^]+$/ });

/** The most signs of a quote that begin a line in these characters. */
export const quotesIn = (characters) => Math.max(0, ...characters.split(new RegExp(EOL)).slice(1).map((line) => line.split('>').length - 1));

/** Whether these characters go over the end of a line. */
export const goesOver = (characters) => /[\r\n]/.test(characters);

/** The text that an entity stands for, or nothing when it stands for none. Its name counts with its capitals. */
export function meaning(characters) {
  const name = characters.slice(1, -1);
  if (name[0] !== '#') return Object.hasOwn(NAMED, name) ? NAMED[name] : null;
  const code = name[1].toLowerCase() === 'x' ? Number(`0x${name.slice(2)}`) : Number(name.slice(1));
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : null;
}

/** What a mark round words says about them. */
export const flagOf = (characters) => (characters[0] === '~' ? 'struck' : ['', 'emphasis', 'strong'][characters.length]);
