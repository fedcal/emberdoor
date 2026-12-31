#!/usr/bin/env node
/**
 * Every picture, font, sound and clip of the brand kit has a row that says whose it is.
 *
 *   node scripts/check-brand-kit.mjs [--root <folder holding brand/>]
 *
 * The files are those of `brand/kit/manifest.json` and of `brand/source/fonts/`. The rows are in
 * `brand/asset-rights.json`, written by a person: `path` (a file, or a folder ending in `/`),
 * `author`, `source`, `licence`, `uses` (what the licence allows; the kit needs "press") and
 * `madeWithModel` ("yes", "no" or "not stated"). The script cannot verify what a row says.
 *
 * Exit 0: every file has a complete row. 1: a file has none, or its row is incomplete or does not
 * allow the use. 2: the kit or the rows cannot be read. It does not yet read the press texts.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

let kit;
let rows = null;
try {
  kit = files();
  if (fs.existsSync(path.join(root, 'brand', 'asset-rights.json'))) rows = read('asset-rights.json').rows;
  else rows = [];
  if (!kit.length || !Array.isArray(rows)) throw new Error('no file in the kit, or no list of rows');
} catch (e) {
  console.error(`could not check the kit: ${e.message}`);
  process.exit(2);
}
const found = kit.flatMap((f) => problems(f, rows));
for (const line of found) console.log(line);
console.log(`${kit.length} files, ${found.length} problems. What a row says is not verified.`);
process.exitCode = found.length ? 1 : 0;
