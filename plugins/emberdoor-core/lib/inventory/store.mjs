/**
 * `.emberdoor/inventory/inventory.json`: written and read only inside the project. A checkout can ship
 * that folder as a link to somewhere else, or an inventory of its own: a link is refused, and a file
 * that has not this program's shape is no inventory.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { paths } from '../emberdoor.mjs';
import { CouldNotMeasure } from './files.mjs';
import { FORMAT } from './build.mjs';
import { NOT_LISTED } from './reading-list.mjs';

const MAX_BYTES = 256 * 1024 * 1024;
const NAME = 'inventory.json';
/** The folder keeps itself out of git, so that no project has to change its own ignore file. */
const IGNORE = '# Rebuilt from the tree: lists paths and names.\n*\n';

export const relOf = (root) => path.relative(root, path.join(paths(root).base, 'inventory', NAME)).split(path.sep).join('/');

const lstat = (p) => { try { return fs.lstatSync(p); } catch (e) { if (e.code === 'ENOENT') return null; throw new CouldNotMeasure(`cannot inspect ${path.basename(p)} (${e.code})`); } };

function place(root) {
  const { base } = paths(root);
  const dir = path.join(base, 'inventory');
  for (const p of [base, dir]) {
    const st = lstat(p);
    if (st && !st.isDirectory()) throw new CouldNotMeasure(`${path.basename(p)} is ${st.isSymbolicLink() ? 'a link' : 'not a folder'}; the inventory is only kept inside the project`);
  }
  const file = path.join(dir, NAME);
  const st = lstat(file);
  if (st && !st.isFile()) throw new CouldNotMeasure(`${NAME} is ${st.isSymbolicLink() ? 'a link' : 'not a file'}; the inventory is only kept inside the project`);
  return { base, dir, file, size: st?.size ?? null };
}

function replace(file, text) {
  const tmp = `${file}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, text, { flag: 'wx', mode: 0o600 });
  fs.renameSync(tmp, file);
}

export const initialised = (root) => lstat(paths(root).base)?.isDirectory() === true;

export function writeInventory(root, inventory) {
  const { dir, file } = place(root);
  const { entries, ...rest } = inventory;
  const head = JSON.stringify(rest, null, 1).slice(0, -2);
  const text = `${head},\n "entries": [\n${entries.map((e) => `  ${JSON.stringify(e)}`).join(',\n')}\n ]\n}\n`;
  if (text.length > MAX_BYTES) throw new CouldNotMeasure('the inventory is too large to write');
  try {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir);
    if (!lstat(path.join(dir, '.gitignore'))) replace(path.join(dir, '.gitignore'), IGNORE);
    replace(file, text); // an interrupted build leaves the previous inventory
  } catch (e) {
    throw e instanceof CouldNotMeasure ? e : new CouldNotMeasure(`cannot write the inventory (${e.code ?? 'error'})`);
  }
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v) => typeof v === 'string';
const listOf = (v, test) => Array.isArray(v) && v.every(test);
const place_ = (v) => isObject(v) && text(v.path);

const PASS = 'pass.json';

/** What the reader said it read, `{ path: mark }`; empty when there is none or it is not of this shape. */
export function readPass(root) {
  const file = path.join(place(root).dir, PASS);
  const st = lstat(file);
  if (!st || !st.isFile() || st.size > MAX_BYTES) return {};
  try {
    const v = JSON.parse(fs.readFileSync(file, 'utf8'));
    return isObject(v) && isObject(v.done) ? Object.fromEntries(Object.entries(v.done).filter(([, m]) => typeof m === 'string')) : {};
  } catch { return {}; }
}

export function writePass(root, done) {
  replace(path.join(place(root).dir, PASS), `${JSON.stringify({ done }, null, 1)}\n`);
}

/** The inventory on disk, or null when there is none. One this version did not write is refused. */
export function readInventory(root) {
  const { file, size } = place(root);
  if (size === null) return null;
  if (size > MAX_BYTES) throw new CouldNotMeasure('the inventory is too large to read');
  let v;
  try { v = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { throw new CouldNotMeasure('the inventory cannot be read'); }
  if (isObject(v) && v.format !== FORMAT) throw new CouldNotMeasure('the inventory was written by another version');
  const ok = isObject(v) && typeof v.complete === 'boolean' && isObject(v.counts) && isObject(v.environment) && isObject(v.reading)
    && listOf(v.entries, (e) => place_(e) && text(e.class) && text(e.state) && (e.leftOut === undefined || Object.hasOwn(NOT_LISTED, e.leftOut))) && listOf(v.modules, (m) => place_(m) && listOf(m.stacks, (s) => text(s?.id)) && listOf(m.entryPoints, (e) => text(e?.file)) && Array.isArray(m.tests) && Array.isArray(m.commands))
    && listOf(v.environment.variables, (x) => isObject(x) && text(x.name) && listOf(x.declaredIn, (d) => place_(d) && ['present', 'empty', 'reference'].includes(d.value)) && listOf(x.readIn, place_)) && listOf(v.failures, place_) && listOf(v.ignored, text) && Number.isFinite(v.maxFileBytes);
  if (!ok) throw new CouldNotMeasure('the inventory has not the shape this version writes');
  return v;
}
