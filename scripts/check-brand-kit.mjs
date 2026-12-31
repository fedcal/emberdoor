#!/usr/bin/env node
/**
 * Every picture, font, sound and clip of the brand kit has a row that says whose it is, and every sentence of
 * the press texts has an entry that says what kind of sentence it is and what it rests on.
 *
 *   node scripts/check-brand-kit.mjs [--root <folder holding brand/>]
 *
 * The files are those of `brand/kit/manifest.json` and of `brand/source/fonts/`. The rows are in
 * `brand/asset-rights.json`, written by a person: `path` (a file, or a folder ending in `/`),
 * `author`, `source`, `licence`, `uses` (what the licence allows; the kit needs "press") and
 * `madeWithModel` ("yes", "no" or "not stated"). The script cannot verify what a row says.
 *
 * The entries of the press texts are in `brand/press-sentences.json`; `scripts/lib/press-texts.mjs` says what each
 * kind needs. A new or changed sentence has no entry, and that is a problem. The words that look like a number, a
 * comparison or an open capability are printed as hints for the reader who confirms the kinds, and change nothing.
 *
 * Exit 0: both parts are clean. 1: a file has no row, or one that is incomplete or does not allow the use, or a
 * press text has a problem. 2: no problem was found, and something could not be read. Both lists are printed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { pressReport } from './lib/press-texts.mjs';

const MEDIA = /\.(png|jpe?g|gif|webp|svg|ico|icns|ttf|otf|woff2?|mp3|wav|ogg|mp4|mov|webm)$/i;
const ANSWERS = ['yes', 'no', 'not stated'];
const i = process.argv.indexOf('--root');
const root = i < 0 ? path.join(path.dirname(fileURLToPath(import.meta.url)), '..') : process.argv[i + 1];
const read = (...p) => JSON.parse(fs.readFileSync(path.join(root, 'brand', ...p), 'utf8'));

function problems(file, rows) {
  const row = rows.find((r) => r.path === file)
    ?? rows.find((r) => typeof r.path === 'string' && r.path.endsWith('/') && file.startsWith(r.path));
  if (!row) return [`${file}: no row`];
  const found = ['author', 'source', 'licence'].filter((k) => !String(row[k] ?? '').trim()).map((k) => `${file}: the row has no ${k}`);
  if (!ANSWERS.includes(row.madeWithModel)) found.push(`${file}: "madeWithModel" must be one of ${ANSWERS.join(', ')}`);
  if (!Array.isArray(row.uses) || !row.uses.includes('press')) found.push(`${file}: the licence does not allow the use "press"`);
  return found;
}

function files() {
  const listed = read('kit', 'manifest.json').files.map((f) => `kit/${f.path}`);
  const fonts = path.join(root, 'brand', 'source', 'fonts');
  const own = fs.existsSync(fonts) ? fs.readdirSync(fonts).map((n) => `source/fonts/${n}`) : [];
  return [...listed, ...own].filter((f) => MEDIA.test(f));
}

/** The rows a person wrote. No file yet is no row, not a kit that cannot be read. */
function rights() {
  const { rows } = fs.existsSync(path.join(root, 'brand', 'asset-rights.json')) ? read('asset-rights.json') : { rows: [] };
  if (!Array.isArray(rows)) throw new Error('brand/asset-rights.json has no list of rows');
  return rows;
}

let found = [];
let unread = [];
try {
  const kit = files();
  if (!kit.length) throw new Error('no file in the kit');
  const rows = rights();
  found = kit.flatMap((f) => problems(f, rows));
  for (const line of found) console.log(line);
  console.log(`${kit.length} files, ${found.length} problems. What a row says is not verified.`);
} catch (e) {
  unread = [`could not check the kit: ${e.message}`];
  console.error(unread[0]);
}
const press = pressReport(root);
for (const f of press.findings) console.log(`${f.where}: ${f.message}`);
for (const u of press.unmeasured) console.log(`not measured: ${u.where}: ${u.message}`);
for (const n of press.notes) console.log(`note: ${n}`);
console.log(`press texts: ${press.findings.length} problems, ${press.unmeasured.length} not measured. ${press.readers.length ? `${press.readers.join('; ')}. ` : ''}The kinds are their judgement, not this check's.`);
process.exitCode = found.length + press.findings.length ? 1 : unread.length + press.unmeasured.length ? 2 : 0;
