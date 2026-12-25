/**
 * The rows a project keeps for a register: finding the file and reading it whole, or saying why not.
 * Node standard library only.
 *
 *   rowsFile(root, id)     { file }, { missing, error } when the project does not keep it, or { error }
 *   readRows(file, d)      { rows, lines, emptyBecause } or { error }. Never the content in an error.
 *   keptRegisters(root)    { ids, strange: [{ name, message }] }: what is in .emberdoor/registers. A
 *                          file nobody can read as a register is named, so that it is not taken as checked.
 */

import fs from 'node:fs';
import path from 'node:path';

import { paths } from './emberdoor.mjs';
import { parseCsv } from './parse/index.mjs';
import { entry, readText, why } from './read-whole.mjs';
import { BUILT_IN, ID } from './register-description.mjs';
import { isFilled, isObject, show } from './register-values.mjs';

const NOT_ROWS = new Set(['.DS_Store', '.gitkeep', '.gitignore', 'README.md']);
export const strip = (s) => s.replace(/^\uFEFF/, '');
const folder = (root) => path.join(paths(root).base, 'registers');

/* ------------------------------------------------------------------ JSON */

/**
 * Two things JSON.parse does not tell, read from text it has accepted: the line each element of the
 * top-level "rows" starts on, and the first key written twice in one object, whose first value is lost.
 */
function scan(text) {
  const lines = [];
  const stack = [];
  let line = 1;
  let twice = null;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    const top = stack.at(-1);
    if (c === '\n') line += 1;
    else if (c === '"') {
      const from = i;
      for (i += 1; text[i] !== '"'; i += 1) if (text[i] === '\\') i += 1;
      if (!top?.keys || !top.expectsKey) continue;
      const key = JSON.parse(text.slice(from, i + 1));
      if (top.keys.has(key)) twice ??= { key, line };
      top.keys.add(key);
      top.key = key;
      top.expectsKey = false;
    } else if (c === ',' && top?.keys) top.expectsKey = true;
    else if (c === '{' || c === '[') {
      if (top?.rows) lines.push(line);
      stack.push(c === '{' ? { keys: new Set(), expectsKey: true } : { rows: stack.length === 1 && top.key === 'rows' });
    } else if (c === '}' || c === ']') stack.pop();
  }
  return { lines, twice };
}

/** JSON as { doc } or { error }. The message of JSON.parse quotes the text, so it is not repeated. */
export function parseJson(text) {
  try { return { doc: JSON.parse(text) }; } catch (e) {
    const at = /position (\d+)/.exec(e.message)?.[1];
    return { error: `is not valid JSON${at ? ` (line ${text.slice(0, Number(at)).split('\n').length})` : ''}` };
  }
}

function rowsFromJson(text, d) {
  const { doc, error } = parseJson(text);
  if (error) return { error };
  if (!isObject(doc) || doc.register !== d.id) return { error: `must be an object with "register": "${d.id}"` };
  const extra = Object.keys(doc).filter((k) => !['register', 'rows', 'emptyBecause'].includes(k));
  if (extra.length) return { error: `does not know ${extra.map(show).join(', ')}` };
  if (!Array.isArray(doc.rows) || !doc.rows.every(isObject)) return { error: '"rows" must be a list of objects' };
  const { lines, twice } = scan(text);
  if (twice) return { error: `writes ${show(twice.key)} twice in one object (line ${twice.line}), so one of the two values is lost` };
  return { rows: doc.rows, lines, emptyBecause: typeof doc.emptyBecause === 'string' && isFilled(doc.emptyBecause) ? doc.emptyBecause : null };
}

/* ------------------------------------------------------------------- CSV */

/** A cell as the value its field expects. What does not fit stays text and is reported by the check. */
function fromCell(cell, spec, comma) {
  const s = cell.trim();
  if (s === '') return undefined;
  // Where 3,5 is a number, 1.500 may be one and a half or fifteen hundred: nobody guesses.
  if (spec?.type === 'number' && (comma ? /^-?\d+(,\d+)?$/ : /^-?\d+(\.\d+)?$/).test(s)) return Number(s.replace(',', '.'));
  if (spec?.type === 'boolean' && /^(true|false)$/i.test(s)) return s.toLowerCase() === 'true';
  if (spec?.type === 'list') return s.split(';').map((x) => fromCell(x, spec.of, comma)).filter((x) => x !== undefined);
  return s;
}

/** Columns as [{ name, field, part }], or why the header cannot be read without losing a value. */
function columns(header) {
  const names = header.map((h) => h.trim());
  const twice = names.find((n, i) => names.indexOf(n) !== i);
  if (twice !== undefined) return { error: `two columns are named ${show(twice)}` };
  const all = names.map((name) => {
    const dot = name.indexOf('.');
    return dot < 0 ? { name, field: name, part: null } : { name, field: name.slice(0, dot), part: name.slice(dot + 1) };
  });
  const cut = all.find((c) => c.part === '' || (c.part && !c.field));
  if (cut) return { error: `the column ${show(cut.name)} has no complete name` };
  const both = all.find((c) => c.part && names.includes(c.field));
  return both ? { error: `the columns ${show(both.field)} and ${show(both.name)} write the same field` } : { all };
}

function rowsFromCsv(text, d) {
  // A spreadsheet set to a European language separates cells with ";" and writes 3,5 for 3.5.
  const head = text.split(/\r?\n|\r/, 1)[0];
  const comma = !head.includes(',') && head.includes(';');
  const parsed = parseCsv(text, { header: true, delimiter: comma ? ';' : ',' });
  if (!parsed.ok) return { error: `${parsed.reason}: ${parsed.detail ?? ''}${parsed.line ? ` (row ${parsed.line})` : ''}` };
  const cols = columns(parsed.header);
  if (cols.error) return cols;
  const known = { ...BUILT_IN, ...d.fields };
  const spec = (c) => (!c.part && Object.hasOwn(known, c.field) ? known[c.field] : null);
  const rows = [];
  const lines = [];
  // The file line is only known when no cell holds a line break; otherwise the row number is enough.
  const plain = text.replace(/(\r?\n|\r)$/, '').split(/\r?\n|\r/).length === parsed.value.length + 1;
  parsed.value.forEach((rec, i) => {
    // Through a Map: assigning to row["__proto__"] would lose the cell without a word.
    const row = new Map();
    cols.all.forEach((c, n) => {
      const value = fromCell(rec[parsed.header[n]], spec(c), comma);
      if (value === undefined) return;
      row.set(c.field, c.part ? Object.fromEntries([...Object.entries(row.get(c.field) ?? {}), [c.part, value]]) : value);
    });
    if (!row.size) return; // a blank line at the end of a spreadsheet
    rows.push(Object.fromEntries(row));
    lines.push(plain ? i + 2 : null);
  });
  return { rows, lines, emptyBecause: null };
}

/* ----------------------------------------------------------------- files */

export function readRows(file, d) {
  let text;
  try { text = strip(readText(file)); } catch (e) { return { error: `cannot be read (${why(e)})` }; }
  return /\.csv$/i.test(file) ? rowsFromCsv(text, d) : rowsFromJson(text, d);
}

export function rowsFile(root, id) {
  const dir = folder(root);
  let found;
  try {
    found = ['json', 'csv'].map((e) => path.join(dir, `${id}.${e}`)).filter(entry);
    if (!found.length && entry(dir)) fs.readdirSync(dir); // a folder that leads nowhere is not an empty one
  } catch (e) { return { error: `.emberdoor/registers cannot be read (${why(e)})` }; }
  if (found.length > 1) return { error: `both ${id}.json and ${id}.csv exist: keep one, so that they cannot disagree` };
  return found.length ? { file: found[0] } : { missing: true, error: `this project does not keep it yet (.emberdoor/registers/${id}.json or .csv)` };
}

export function keptRegisters(root) {
  const dir = folder(root);
  let names;
  try { names = entry(dir) ? fs.readdirSync(dir).sort() : []; } catch (e) {
    return { ids: [], strange: [{ name: '.emberdoor/registers', message: `cannot be read (${why(e)})` }] };
  }
  const id = (n) => /^(.+)\.(json|csv)$/.exec(n)?.[1];
  const good = (n) => ID.test(id(n) ?? '');
  return {
    ids: [...new Set(names.filter(good).map(id))],
    strange: names.filter((n) => !good(n) && !NOT_ROWS.has(n))
      .map((name) => ({ name, message: 'is not a register: a file here is named <id>.json or <id>.csv, in small letters, and is not in a folder' })),
  };
}
