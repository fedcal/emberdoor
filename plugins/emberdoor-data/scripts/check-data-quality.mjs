#!/usr/bin/env node
/**
 * Does a snapshot of a data set keep the rules written for it?
 *
 *   node check-data-quality.mjs --rules <rules.json> --data <snapshot.csv or .json>
 *
 * rules.json: { "columns": { "id": { "notNull": true, "unique": true }, "total": { "range": [0, 100000] }, "state": { "enum": ["open", "paid"] } } }
 * A number is written with a point and no thousands sign: 1234.5. An empty cell breaks notNull and no other rule.
 * Exit 0: no row breaks a rule. 1: one does; each rule prints how many rows and the first one, never the value.
 * 2: could not measure: a column is missing, there is no row, a rule cannot be read.
 */
import fs from 'node:fs';
import path from 'node:path';

import { parseCsv } from '../lib/csv.mjs';

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const oneLine = (s) => String(s).replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ').slice(0, 200);
const unread = (list) => { for (const s of list) console.error(`could not measure: ${oneLine(s)}`); return 2; };
const empty = (v) => v === undefined || v === null || v === '';
const number = (v) => (typeof v === 'number' ? v : /^-?\d+(\.\d+)?$/.test(String(v)) ? Number(v) : NaN);

/** Each rule: is its argument usable, and which rows break it. */
const RULES = {
  notNull: { fits: (a) => a === true, broken: (values) => values.flatMap((v, i) => (empty(v) ? [i] : [])) },
  unique: {
    fits: (a) => a === true,
    broken: (values) => { const seen = new Set(); return values.flatMap((v, i) => { if (empty(v)) return []; const k = String(v); if (seen.has(k)) return [i]; seen.add(k); return []; }); },
  },
  range: { fits: (a) => Array.isArray(a) && a.length === 2 && a.every((x) => x === null || Number.isFinite(x)) && a.some((x) => x !== null), broken: (values, [min, max]) => values.flatMap((v, i) => { const n = number(v); return !empty(v) && !(n >= (min ?? -Infinity) && n <= (max ?? Infinity)) ? [i] : []; }) },
  enum: { fits: (a) => Array.isArray(a) && a.length > 0, broken: (values, list) => { const ok = new Set(list.map(String)); return values.flatMap((v, i) => (!empty(v) && !ok.has(String(v)) ? [i] : [])); } },
};

function read(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  if (path.extname(file).toLowerCase() === '.csv') return text.trim() ? parseCsv(text) : { header: [], rows: [] };
  const rows = JSON.parse(text);
  if (!Array.isArray(rows) || !rows.every(isObject)) return { error: 'the snapshot is not a list of objects' };
  return { header: [...new Set(rows.flatMap(Object.keys))], rows };
}

function main(argv) {
  const opt = Object.fromEntries(argv.map((a, i) => [a, argv[i + 1]]).filter((_, i) => i % 2 === 0));
  if (argv.length !== 4 || !opt['--rules'] || !opt['--data']) { console.error('usage: check-data-quality.mjs --rules <rules.json> --data <snapshot.csv or .json>'); return 2; }
  const columns = JSON.parse(fs.readFileSync(opt['--rules'], 'utf8').replace(/^\uFEFF/, ''))?.columns;
  if (!isObject(columns) || !Object.keys(columns).length) return unread(['the rules name no column']);
  const rules = Object.entries(columns).flatMap(([column, r]) => Object.entries(isObject(r) ? r : { '?': r }).map(([kind, arg]) => ({ column, kind, arg })));
  const strange = rules.filter((r) => !Object.hasOwn(RULES, r.kind) || !RULES[r.kind].fits(r.arg));
  if (!rules.length || strange.length) return unread(strange.length ? strange.map((r) => `the rule ${r.kind} of ${r.column} cannot be used`) : ['no column has a rule']);
  const { header, rows, error } = read(opt['--data']);
  if (error) return unread([error]);
  if (!rows.length) return unread(['no-rows: the snapshot is empty, so no rule was tried']);
  const missing = Object.keys(columns).filter((c) => !header.includes(c));
  if (missing.length) return unread(missing.map((c) => `column-missing: ${c}`));
  const broken = rules.map((r) => ({ ...r, at: RULES[r.kind].broken(rows.map((x) => x[r.column]), r.arg) })).filter((r) => r.at.length);
  for (const r of broken) console.log(oneLine(`${r.column} ${r.kind}: ${r.at.length} of ${rows.length} rows, the first is row ${r.at[0] + 1}`));
  if (broken.length) return 1;
  console.log(`${rows.length} rows, ${rules.length} rule${rules.length === 1 ? '' : 's'}, none broken. A rule nobody wrote was not tried.`);
  return 0;
}

try { process.exitCode = main(process.argv.slice(2)); } catch (e) { process.exitCode = unread([e.code ? `a file cannot be read (${e.code})` : e instanceof SyntaxError ? 'a file is not JSON' : e.message]); }
