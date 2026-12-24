import { ok, cnm, guard, dict } from './result.mjs';
import { decodeText } from './text.mjs';

/**
 * RFC 4180 CSV (section 2): records end in CRLF (bare LF or CR is also accepted),
 * the last record may omit its line break, fields may be double-quoted, a quote
 * inside a quoted field is doubled, and unquoted fields may not contain quotes.
 * Quoted fields keep embedded line breaks byte for byte.
 *
 * Strictness: an unterminated quote, a stray quote, or text after a closing quote is
 * could-not-measure. A ragged row is could-not-measure only in `header` mode, where
 * RFC 4180 rule 4 (same field count on every line) is needed to build records.
 */
export function parseCsv(input, { header = false, delimiter = ',' } = {}) {
  return guard(() => {
    const decoded = decodeText(input);
    if (!decoded.ok) return decoded;
    const rows = tokenize(decoded.value, delimiter);
    if (!rows.ok) return rows;
    if (!header) return ok(rows.value);
    if (rows.value.length === 0) return ok([], { header: [] });
    const [names, ...body] = rows.value;
    const records = [];
    for (let i = 0; i < body.length; i += 1) {
      if (body[i].length !== names.length) {
        return cnm('ragged-row', `row ${i + 2} has ${body[i].length} fields, expected ${names.length}`, i + 2);
      }
      const rec = dict();
      names.forEach((n, j) => { rec[n] = body[i][j]; });
      records.push(rec);
    }
    return ok(records, { header: names });
  });
}

function tokenize(text, delimiter) {
  const rows = [];
  let row = [];
  let field = '';
  let i = 0;
  let line = 1;
  let atFieldStart = true;
  const n = text.length;

  const endField = () => { row.push(field); field = ''; atFieldStart = true; };
  const endRow = () => { endField(); rows.push(row); row = []; };

  while (i < n) {
    const c = text[i];
    if (atFieldStart && c === '"') {
      i += 1;
      let closed = false;
      while (i < n) {
        if (text[i] === '"') {
          if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
          closed = true; i += 1; break;
        }
        if (text[i] === '\n') line += 1;
        field += text[i];
        i += 1;
      }
      if (!closed) return cnm('unterminated-quote', 'a quoted field is never closed', line);
      const next = text[i];
      if (i < n && next !== delimiter && next !== '\n' && next !== '\r') {
        return cnm('text-after-quote', 'unexpected character after closing quote', line);
      }
      atFieldStart = false;
      continue;
    }
    if (c === '"') return cnm('stray-quote', 'a quote inside an unquoted field', line);
    if (c === delimiter) { endField(); i += 1; continue; }
    if (c === '\r' || c === '\n') {
      endRow();
      if (c === '\r' && text[i + 1] === '\n') i += 1;
      i += 1; line += 1;
      continue;
    }
    field += c;
    atFieldStart = false;
    i += 1;
  }
  // final record without a trailing line break
  if (!atFieldStart || row.length > 0) endRow();
  return ok(rows);
}
