/**
 * How large a register may be. Past a limit nothing is judged: the answer is "could not measure", never
 * a run that does not end. Node standard library only.
 *
 *   overLimit(text, csv)      why this text is too large, or null. One pass over it.
 *   fileOverLimit(file)       the same for a file. Null also for what cannot be read: the kernel says why.
 */

import fs from 'node:fs';

import { MAX_TEXT } from './amount.mjs';
import { kernel } from './kernel.mjs';

const MIB = 1024 * 1024;
/** A spreadsheet has the limit of the kernel's reader. JSON writes more characters for the same row. */
const MAX_BYTES = { csv: 16 * MIB, json: 64 * MIB };
/** Of a line of a spreadsheet, and so of each cell without quotes. JSON may hold a whole register on one line. */
const MAX_LINE = MAX_TEXT;
const MAX_COLUMNS = 200;
const [QUOTE, BACKSLASH, LF, CR] = ['"', '\\', '\n', '\r'].map((c) => c.charCodeAt(0));

/** The longest line and the longest quoted value, with every character looked at once. */
function longest(text, csv) {
  let [line, quoted, lineStart, quoteStart] = [0, 0, 0, -1];
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    if (c === LF || c === CR) { line = Math.max(line, i - lineStart); lineStart = i + 1; }
    else if (quoteStart < 0) { if (c === QUOTE) quoteStart = i + 1; }
    else if (csv ? c === QUOTE && text.charCodeAt(i + 1) === QUOTE : c === BACKSLASH) i += 1; // the next character is part of the value
    else if (c === QUOTE) { quoted = Math.max(quoted, i - quoteStart); quoteStart = -1; }
  }
  return { line: Math.max(line, text.length - lineStart), quoted: quoteStart < 0 ? quoted : Math.max(quoted, text.length - quoteStart) };
}

export function overLimit(text, csv) {
  const found = longest(text, csv);
  if (found.quoted > MAX_TEXT) return `holds a value of ${found.quoted} characters, and the limit is ${MAX_TEXT}`;
  if (!csv) return null;
  if (found.line > MAX_LINE) return `has a line of ${found.line} characters, and the limit is ${MAX_LINE}`;
  const columns = text.slice(0, MAX_LINE).split(/[\r\n]/, 1)[0].split(/[,;]/).length;
  return columns > MAX_COLUMNS ? `has ${columns} columns, and the limit is ${MAX_COLUMNS}` : null;
}

export function fileOverLimit(file) {
  const csv = /\.csv$/i.test(file);
  const max = MAX_BYTES[csv ? 'csv' : 'json'];
  let text;
  try {
    const st = fs.statSync(file);
    if (!st.isFile()) return null;
    if (st.size > max) return `has ${st.size} bytes, and the limit is ${max}`;
    text = kernel.readText(file);
  } catch { return null; }
  return overLimit(text, csv);
}
