/**
 * One metric, computed from the raw export its definition names. Missing data is never zero: an
 * empty or unreadable cell, a missing column or an export cut at the source's limit gives
 * "not measured" with the reason.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const MAX_BYTES = 20_000_000;
const DEFINITION = ['aggregate', 'column', 'per', 'numeratorSet', 'denominatorSet', 'unit', 'window', 'export'];
const NUMBER = /^-?(?:\d+|\d*\.\d+)(?:[eE][+-]?\d+)?$/;

/** Cells by "," or by ";" as the header says; quotes may hold separators and line breaks. */
export function parseCsv(text) {
  // Only the line end that closes the file is dropped: any other blank line is an empty cell of a
  // one-column export, and skipping it would count missing data as if it did not exist.
  const src = text.replace(/^\uFEFF/, '').replace(/(?:\r\n|\r|\n)$/, '');
  const head = src.slice(0, src.search(/[\r\n]|$/));
  const sep = !head.includes(',') && head.includes(';') ? ';' : ',';
  const table = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const endRow = () => { row.push(cell); table.push(row); row = []; cell = ''; };
  for (let i = 0; i < src.length; i += 1) {
    const c = src[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (src[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i += 1;
      endRow();
    } else cell += c;
  }
  if (quoted) return { error: 'a quote is never closed' };
  if (src !== '') endRow();
  const [header, ...rows] = table;
  if (!header) return { error: 'the file is empty' };
  const names = header.map((h) => h.trim());
  // With more than one column a blank line cannot be a row of data, so trailing ones are ignored.
  while (names.length > 1 && rows.length && rows.at(-1).length === 1 && rows.at(-1)[0] === '') rows.pop();
  if (new Set(names).size !== names.length) return { error: 'two columns have the same name' };
  const bad = rows.findIndex((r) => r.length !== names.length);
  if (bad !== -1) return { error: `data row ${bad + 1} has ${rows[bad].length} cells, the header has ${names.length}: the export may be cut` };
  return { header: names, rows: rows.map((r) => r.map((x) => x.trim())) };
}

/** Reads a file of the project; a path or a link that leads outside it is refused. */
function readInside(root, rel) {
  const real = fs.realpathSync(root);
  let file;
  try { file = fs.realpathSync(path.resolve(real, rel)); } catch { return { error: `${rel} does not exist` }; }
  if (!file.startsWith(real + path.sep)) return { error: `${rel} is outside the project` };
  const stat = fs.statSync(file);
  if (!stat.isFile()) return { error: `${rel} is not a file` };
  if (stat.size > MAX_BYTES) return { error: `${rel} is larger than ${MAX_BYTES} bytes` };
  return { bytes: fs.readFileSync(file) };
}

const missing = (reason) => ({ code: 2, status: 'not measured', reason });

/** `uses` are the registry rows of one metric. */
export function computeMetric(root, uses) {
  if (!uses.length) return missing('the registry has no such metric');
  const [def] = uses;
  const differs = DEFINITION.filter((k) => uses.some((u) => String(u[k] ?? '').trim() !== String(def[k] ?? '').trim()));
  if (differs.length) return { code: 1, status: 'two definitions', reason: `the uses of this metric differ in: ${differs.join(', ')}` };
  if (def.aggregate === 'rate' && String(def.numeratorSet ?? '').trim() !== String(def.denominatorSet ?? '').trim()) {
    return { code: 1, status: 'rate over two sets', reason: `numerator over "${def.numeratorSet}", denominator over "${def.denominatorSet}"` };
  }
  if (!['count', 'sum', 'mean', 'rate'].includes(def.aggregate)) return missing(`unknown aggregate "${def.aggregate}"`);
  if (typeof def.export !== 'string' || !def.export) return missing('the definition names no export');
  const read = readInside(root, def.export);
  if (read.error) return missing(read.error);
  const csv = parseCsv(read.bytes.toString('utf8'));
  if (csv.error) return missing(`${def.export}: ${csv.error}`);
  const n = csv.rows.length;
  const declared = String(def.rowLimit ?? '').trim();
  const limit = Number(declared);
  // A limit that cannot be read would switch the check for a cut export off without saying so.
  if (declared && !(Number.isInteger(limit) && limit > 0)) return missing(`rowLimit "${declared}" is not a whole number above 0`);
  if (declared && n >= limit) return missing(`partial export: ${n} rows, and the source returns at most ${limit}; no total is given`);
  if (!n) return missing(`${def.export} has no data row`);

  const values = (name) => {
    const at = csv.header.indexOf(name);
    if (at === -1) return { error: `no column "${name}" in ${def.export}` };
    const out = [];
    for (const [i, row] of csv.rows.entries()) {
      if (!NUMBER.test(row[at])) return { error: `column "${name}" is ${row[at] === '' ? 'empty' : 'not a number'} in data row ${i + 1}` };
      out.push(Number(row[at]));
    }
    return { out };
  };
  const total = (xs) => xs.reduce((a, b) => a + b, 0);
  let value = n;
  if (def.aggregate !== 'count') {
    const top = values(def.column);
    if (top.error) return missing(top.error);
    value = total(top.out);
    if (def.aggregate === 'mean') value /= n;
    if (def.aggregate === 'rate') {
      const bottom = values(def.per);
      if (bottom.error) return missing(bottom.error);
      const under = total(bottom.out);
      if (under === 0) return missing(`the denominator "${def.per}" sums to 0, so there is no rate`);
      value /= under;
    }
  }
  if (!Number.isFinite(value)) return missing('the values are too large to add');
  return {
    code: 0, status: 'computed', value: Number(value.toPrecision(12)), unit: def.unit, window: def.window, rows: n,
    export: def.export, sha256: crypto.createHash('sha256').update(read.bytes).digest('hex'),
  };
}
