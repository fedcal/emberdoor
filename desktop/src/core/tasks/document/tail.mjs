/**
 * What follows the `]` of a link: `(address "title")`, `[label]` or nothing, which may name a reference.
 * Every search has a limit, so that a thousand links that never end cost a thousand times the limit at most.
 */
import { LONGEST_ADDRESS } from './links.mjs';

const TITLE = 1000;
const spaces = (text, at) => { let end = at; while (text[end] === ' ' || text[end] === '\n') end += 1; return end; };

/** `<in angle brackets>`, or up to a space or the bracket that was not opened inside it. */
export function addressAt(text, at) {
  if (text[at] === '<') {
    const ahead = text.slice(at + 1, at + LONGEST_ADDRESS);
    const length = ahead.search(/[<>\n]/);
    return ahead[length] === '>' ? { to: ahead.slice(0, length), end: at + length + 2 } : null;
  }
  let open = 0;
  let end = at;
  for (; end < text.length && !/\s/.test(text[end]); end += 1) {
    if (end - at > LONGEST_ADDRESS || open > 32) return null;
    if (text[end] === '\\') end += 1;
    else if (text[end] === '(') open += 1;
    else if (text[end] === ')') { if (open === 0) break; open -= 1; }
  }
  return { to: text.slice(at, end), end };
}

/** The place after a title, the same place when there is none, or -1 when it does not close. */
export function titleEnd(text, at) {
  const close = { '"': '"', "'": "'", '(': ')' }[text[at]];
  if (!close) return at;
  const ahead = text.slice(at + 1, at + TITLE);
  const length = ahead.indexOf(close);
  return length === -1 ? -1 : at + length + 2;
}

function inBrackets(text, at) {
  const found = addressAt(text, spaces(text, at + 1));
  if (!found) return null;
  const title = spaces(text, found.end);
  const after = titleEnd(text, title);
  if (after === -1) return null;
  const end = spaces(text, after);
  return text[end] === ')' ? { to: found.to, title: text.slice(title, after), end: end + 1 } : null;
}

export function tailAt(text, at) {
  if (text[at] === '(') {
    const found = inBrackets(text, at);
    if (found) return found;
  }
  if (text[at] === '[') {
    const ahead = text.slice(at + 1, at + TITLE);
    const length = ahead.search(/[[\]]/);
    if (ahead[length] === ']') return { label: ahead.slice(0, length), end: at + length + 2 };
  }
  return { label: '', end: at };
}
