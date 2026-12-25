/**
 * How large a register may be. Past a limit nothing is judged: the answer is "could not measure", never
 * a run that does not end. Node standard library only.
 *
 *   overLimit(text, csv)          why this text is too large, or null. The text is walked, never taken apart.
 *   fileOverLimit(file)           the same for a file. Null also for what cannot be read: the kernel says why.
 *   csvShape(text, delimiter)     { rows, cells, columns, cell, points }: the most columns of a row, the longest cell
 *
 * The limits are on what the kernel's reader finds, and not on the lines of the file: a break inside quotes ends
 * a line and no row. csvShape() takes the same steps as parseCsv() of the kernel, and a test compares the two.
 * It stops at the first limit, before anything is built from the text. A JSON text is walked in the same way.
 */

import fs from 'node:fs';

import { MAX_TEXT } from './amount.mjs';

const MIB = 1024 * 1024;
/** A spreadsheet has the limit of the kernel's reader. JSON writes more characters for the same row. */
const MAX_BYTES = { csv: 16 * MIB, json: 64 * MIB };
const MAX_ROWS = 200_000;
/** Every cell can be a finding, and all of them are held in memory until the answer is printed. */
const MAX_CELLS = 2_500_000;
const MAX_COLUMNS = 100;
/** Columns such as document.path: the kernel builds their field again for each of them. */
const MAX_POINTS = 12;
const MAX_DEPTH = 20;
/** Of a JSON register: { rows: [ row. */
const ROW_DEPTH = 3;
const [QUOTE, BACKSLASH, LF, CR, POINT, COMMA] = ['"', '\\', '\n', '\r', '.', ','].map((c) => c.charCodeAt(0));
const [OPEN, CLOSE] = [['{', '['], ['}', ']']].map((pair) => pair.map((c) => c.charCodeAt(0)));

const over = (what, max, unit) => `${what} over the limit of ${max} ${unit}`;

function csvProblem({ rows, cells, columns, cell, points }) {
  if (cell > MAX_TEXT) return over('holds a value', MAX_TEXT, 'characters');
  if (columns > MAX_COLUMNS) return over('has a row', MAX_COLUMNS, 'columns');
  if (points > MAX_POINTS) return over('has a header', MAX_POINTS, 'points in the names of its columns');
  if (cells > MAX_CELLS) return over('is', MAX_CELLS, 'cells');
  return rows > MAX_ROWS ? over('is', MAX_ROWS, 'rows') : null;
}

export function csvShape(text, delimiter) {
  const mark = delimiter.charCodeAt(0);
  const out = { rows: 0, cells: 0, columns: 0, cell: 0, points: 0 };
  let [column, cell, i] = [0, 0, 0];
  let fresh = true; // at the start of a cell: only there a quote opens one
  const count = (c) => { cell += 1; if (cell > out.cell) out.cell = cell; if (c === POINT && out.rows === 0) out.points += 1; };
  const endCell = () => { column += 1; out.cells += 1; cell = 0; fresh = true; if (column > out.columns) out.columns = column; };
  const endRow = () => { endCell(); out.rows += 1; column = 0; };
  while (i < text.length && !csvProblem(out)) {
    const c = text.charCodeAt(i);
    if (c === QUOTE) {
      if (!fresh) return out; // the kernel refuses the file here
      for (i += 1; i < text.length && cell <= MAX_TEXT; i += 1) {
        if (text.charCodeAt(i) === QUOTE) { if (text.charCodeAt(i + 1) !== QUOTE) break; i += 1; }
        count(text.charCodeAt(i));
      }
      i += 1;
      fresh = false;
      const next = text.charCodeAt(i);
      if (i < text.length && next !== mark && next !== LF && next !== CR) return out; // refused as well
      continue;
    }
    if (c === mark) endCell();
    else if (c === LF || c === CR) { endRow(); if (c === CR && text.charCodeAt(i + 1) === LF) i += 1; }
    else { count(c); fresh = false; }
    i += 1;
  }
  if (!fresh || column > 0) endRow();
  return out;
}

/** Rows, values, fields and depth of a JSON text, counted outside quotes. */
function jsonProblem(text) {
  const commas = [];
  let [rows, cells] = [0, 0];
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    if (c === QUOTE) {
      const from = i + 1;
      for (i = from; i < text.length && text.charCodeAt(i) !== QUOTE; i += 1) if (text.charCodeAt(i) === BACKSLASH) i += 1;
      if (i - from > MAX_TEXT) return over('holds a value', MAX_TEXT, 'characters');
    } else if (OPEN.includes(c)) {
      commas.push(c === OPEN[0] ? 0 : null); // a list may be long: its rows are counted as objects
      if (commas.length === ROW_DEPTH && (rows += 1) > MAX_ROWS) return over('is', MAX_ROWS, 'rows');
      if (commas.length > MAX_DEPTH) return over('is', MAX_DEPTH, 'levels of objects and lists');
    } else if (CLOSE.includes(c)) commas.pop();
    else if (c === COMMA) {
      if ((cells += 1) > MAX_CELLS) return over('is', MAX_CELLS, 'cells');
      if (commas.at(-1) === null) continue;
      commas[commas.length - 1] += 1;
      if (commas.at(-1) >= MAX_COLUMNS) return over('has an object', MAX_COLUMNS, 'fields');
    }
  }
  return null;
}

/** The kernel takes the separator from the first line. Both are tried here, so that its choice cannot matter. */
export function overLimit(text, csv) {
  if (!csv) return jsonProblem(text);
  const plain = text.replace(/^\uFEFF+/, ''); // the kernel drops the mark, and a quote after it opens a cell
  return csvProblem(csvShape(plain, ',')) ?? csvProblem(csvShape(plain, ';'));
}

/** The text of a file, with the limit on the bytes that were read; null when it is not a file. */
function readUpTo(file, max) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK ?? 0));
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile()) return null;
    const bytes = Buffer.alloc(Math.min(st.size, max) + 1); // one more than expected, to see that there is more
    let read = 0;
    for (let n = 1; n > 0 && read < bytes.length; read += n) n = fs.readSync(fd, bytes, read, bytes.length - read, null);
    if (read > max) return { problem: over('is', max, 'bytes') };
    if (read > st.size) return { problem: 'grew while it was read' };
    return { text: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes.subarray(0, read)) };
  } finally { fs.closeSync(fd); }
}

export function fileOverLimit(file) {
  const csv = /\.csv$/i.test(file);
  let read;
  try { read = readUpTo(file, MAX_BYTES[csv ? 'csv' : 'json']); } catch { return null; }
  return read && (read.problem ?? overLimit(read.text, csv));
}
