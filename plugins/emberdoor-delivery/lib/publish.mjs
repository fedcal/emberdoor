/**
 * Text that leaves this machine for a page that people read: a check, the summary of a run (REQ-DELIV-052). Node standard library only.
 *
 *   publishable(text, { findSecret, max }) -> one line that holds no credential, calls nobody and is shown as it is written
 *
 * A line with what looks like a credential is not repaired: all of it is left out, because the part that was not recognised could be the
 * rest of it. A mention becomes `(at)name`, which no platform sends to anybody. The signs of Markdown and of HTML are escaped only where
 * they mean something there, so an ordinary sentence stays the same, letter for letter.
 */
import { clean } from './text.mjs';

export const LEFT_OUT = '(left out: it held what looks like a credential)';
const HTML = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };

export function publishable(text, { findSecret, max = 1000 }) {
  const raw = String(text ?? '');
  // Asked of the text as it came too: a sign that is not printed may stand in the middle of a credential.
  const line = clean(raw, max);
  if ([raw, line, raw.replace(/[^\x21-\x7e]/g, '')].some((t) => findSecret(t))) return LEFT_OUT;
  return line
    .replace(/&(?=#?\w+;)|[<>]/g, (c) => HTML[c])
    .replace(/(^|[^\w])@(?=\w)/g, '$1(at)')
    .replace(/[\\`*[\]|~]|(?<![A-Za-z0-9])_|_(?![A-Za-z0-9])/g, '\\$&')
    .replace(/^(\s*)([#+-]|\d+[.)])(?=\s)/, '$1\\$2')
    .replace(/\b(https?|ftp|mailto|javascript|data):(?=\S)/gi, '$1&#58;')
    .replace(/\bwww\.(?=\w)/gi, 'www&#46;');
}

/** Several lines as one list of a page: no line can become a title, a table or code. */
export const publishedList = (lines, options) => lines.map((l) => `- ${publishable(l.trim(), options)}`).join('\n');
