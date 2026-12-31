/**
 * Reading JavaScript and TypeScript by its text, without a parser. Node standard library only.
 *
 *   uncomment(text)        comments blanked, strings kept; lines keep their number.
 *   unstring(text)         the contents of strings blanked too, the quotes kept.
 *   closing(text, at)      the index of the bracket that closes the one at `at`, or -1.
 *
 * A bracket inside a regular expression can mislead these. The checks that use them ask a person to look.
 */

const TOKEN = /\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|(["'`])(?:\\[\s\S]|(?!\1)[^\\\n]|(?<=`[^`]*)\n)*\1/g;
const blank = (t) => t.replace(/[^\n]/g, ' ');

export const uncomment = (text) => text.replace(TOKEN, (t) => (t[0] === '/' ? blank(t) : t));
export const unstring = (text) => text.replace(TOKEN, (t) => (t[0] === '/' ? blank(t) : `${t[0]}${blank(t.slice(1, -1))}${t[0]}`));

const PAIRS = { '(': ')', '{': '}', '[': ']' };

export function closing(text, at) {
  const [open, close] = [text[at], PAIRS[text[at]]];
  let depth = 0;
  for (let i = at; i < text.length; i += 1) {
    if (text[i] === open) depth += 1;
    else if (text[i] === close) {
      depth -= 1;
      if (!depth) return i;
    }
  }
  return -1;
}
