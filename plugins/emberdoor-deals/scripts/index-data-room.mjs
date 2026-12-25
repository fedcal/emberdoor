#!/usr/bin/env node
/**
 * index-data-room: the fingerprint (SHA-256) of every document in the room, so that a later change shows.
 *
 *   node index-data-room.mjs [--root <dir>] [--check] [--accept <row id>]...
 *
 * Reads .emberdoor/registers/data-room.json. For each row "in-room" whose document is a file with no
 * fingerprint, it records one. A fingerprint already there is never replaced: when the file is different,
 * the row is reported, because the other side may have read the old one. After a person has looked,
 * --accept <row id> records the new file for that row. --check writes nothing.
 *
 * It fills in fingerprints only. `emberdoor register check data-room` judges the register itself.
 *
 * EXIT CODES: 0 every file in the room has a fingerprint that matches · 1 a file changed, is outside the project or
 * (with --check) has no fingerprint · 2 could not measure: no register, no items, or a file missing or unreadable.
 * Node >= 22, standard library only. Nothing leaves the machine.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { stateName } from '../lib/state-folders.mjs';

const USAGE = 'usage: index-data-room.mjs [--root <dir>] [--check] [--accept <row id>]...';

/** A register is a file: its text is printed on one line, and an id goes in a command only when quotes hold it. */
const oneLine = (s) => String(s).replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ');
const PLAIN_ID = /^[\p{L}\p{N}_./:+@,=()'[\]][\p{L}\p{N}_./: +@,=()'[\]-]*$/u;
const acceptHint = (id) => (typeof id === 'string' && PLAIN_ID.test(id) ? `then --accept "${id}"`
  : 'then give the row a plain id (a shell would read this one) and accept it by that id');

function parse(argv) {
  const out = { root: '.', check: false, accept: new Set() };
  for (let i = 0; i < argv.length; i += 1) {
    const value = argv[i + 1];
    if (argv[i] === '--check') out.check = true;
    else if (['--root', '--accept'].includes(argv[i]) && value !== undefined && !value.startsWith('--')) {
      if (argv[i] === '--root') out.root = value; else out.accept.add(value);
      i += 1;
    } else return { error: `${argv[i]} is not understood. ${USAGE}` };
  }
  if (out.check && out.accept.size) return { error: '--check writes nothing, so it cannot accept a change' };
  return out;
}

function load(root, register) {
  const file = path.join(root, register);
  let text;
  try { text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''); } catch (e) {
    const csv = fs.existsSync(file.replace(/\.json$/, '.csv'));
    return { error: csv ? 'the data room is kept as .csv: fingerprints need the .json form' : `${register} cannot be read (${e.code})` };
  }
  let doc;
  try { doc = JSON.parse(text); } catch (e) { return { error: `${register} is not valid JSON: ${e.message}` }; }
  if (doc?.register !== 'data-room' || !Array.isArray(doc.rows)) return { error: `${register} must hold "register": "data-room" and "rows"` };
  return doc.rows.length ? { doc } : { error: 'the request list is empty: an empty list is not a complete room' };
}

const isLink = (s) => /^https?:\/\//i.test(s);

/** The file of a row inside the project, or why it cannot be used. Links have no file to read. */
function documentOf(row, root) {
  const d = row?.document;
  const rel = typeof d === 'string' ? d : d?.path;
  if (row?.state !== 'in-room' || typeof rel !== 'string' || isLink(rel)) return null;
  try {
    const full = fs.realpathSync(path.resolve(root, rel)); // a link that leads out of the project is outside it
    const inside = path.relative(fs.realpathSync(root), full);
    if (!inside || inside.startsWith('..') || path.isAbsolute(inside)) return { rel, problem: 'is outside the project' };
    return { rel, now: crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex'), before: d.sha256?.toLowerCase() };
  } catch (e) {
    return { rel, problem: `cannot be read (${e.code})`, unread: true };
  }
}

function main() {
  const args = parse(process.argv.slice(2));
  if (args.error) { console.error(`could not measure: ${args.error}`); return 2; }
  const root = path.resolve(args.root);
  const register = `${stateName(root)}/registers/data-room.json`;
  const file = path.join(root, register);
  const got = load(root, register);
  if (got.error) { console.error(`could not measure: ${got.error}`); return 2; }
  const unknown = [...args.accept].filter((id) => !got.doc.rows.some((r) => r?.id === id));
  if (unknown.length) { console.error(`could not measure: no row is named ${unknown.join(', ')}`); return 2; }

  let [added, matching, problems, unread] = [0, 0, 0, 0];
  const say = (row, text) => { problems += 1; console.log(oneLine(`${row.id}  ${text}`)); };
  const rows = got.doc.rows.map((row) => {
    const d = documentOf(row, root);
    if (!d) return row;
    if (d.problem) { say(row, `${d.rel} ${d.problem}`); if (d.unread) unread += 1; return row; }
    if (d.before === d.now) { matching += 1; return row; }
    if (d.before && !args.accept.has(row.id)) { say(row, `${d.rel} changed after it was indexed: look at it, ${acceptHint(row.id)}`); return row; }
    if (args.check) { say(row, `${d.rel} has no fingerprint yet`); return row; }
    added += 1;
    return { ...row, document: { path: d.rel, sha256: d.now } };
  });
  if (added) fs.writeFileSync(file, `${JSON.stringify({ ...got.doc, rows }, null, 2)}\n`);
  const open = rows.filter((r) => r?.state === 'open').length;
  console.log(`${matching} unchanged, ${added} recorded, ${problems} to look at, ${open} of ${rows.length} items still open`);
  return unread ? 2 : problems ? 1 : 0; // 2 wins over 1: a file nobody could read was not checked
}

process.exitCode = main();
