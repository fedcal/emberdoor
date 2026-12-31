#!/usr/bin/env node
/**
 * Is a workpaper complete, and are its files still the ones it was made from?
 *
 *   node workpaper-verify.mjs <workpaper.json>... [--keep] [--on YYYY-MM-DD]
 *   node workpaper-verify.mjs --inputs <file>...     prints the inputs[] of a new workpaper, with fingerprints
 *
 * Run it from the project. Exit 0: the contract holds, every input has the fingerprint in the workpaper, the
 * document is there and carries the notice of its reserved act. 1: something of that is not so. 2: could not
 * measure. With --keep, a workpaper that answers 0 is copied to workpapers/ in the state folder, which git keeps.
 * No answer says that the work is right.
 */
import path from 'node:path';

import { projectRoot } from '../lib/emberdoor.mjs';
import { why } from '../lib/read-whole.mjs';
import { brief, isDate, printJson } from '../lib/register-values.mjs';
import { today } from '../lib/registers.mjs';
import { fingerprint, keepWorkpaper, readWorkpaper, verifyWorkpaper } from '../lib/workpaper.mjs';

const USAGE = 'usage: workpaper-verify.mjs <workpaper.json>... [--keep] [--on YYYY-MM-DD] | --inputs <file>...';
const say = (s) => console.log(brief(s));
const unread = (s) => console.error(`could not measure: ${brief(s)}`);

function parse(argv) {
  const opt = { files: [], keep: false, inputs: false, on: today() };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--keep') opt.keep = true;
    else if (argv[i] === '--inputs') opt.inputs = true;
    else if (argv[i] === '--on') { i += 1; opt.on = argv[i]; } else if (argv[i].startsWith('--')) return null;
    else opt.files.push(argv[i]);
  }
  return opt.files.length && isDate(opt.on) && !(opt.keep && opt.inputs) ? opt : null;
}

function inputs(root, files) {
  const rows = files.map((f) => ({ path: path.relative(root, path.resolve(f)).split(path.sep).join('/') })).map((r) => ({ ...r, ...fingerprint(root, r.path) }));
  const bad = rows.filter((r) => r.problem);
  for (const r of bad) unread(`${r.path} ${r.problem}`);
  if (!bad.length) console.log(printJson(rows.map(({ path: p, sha256 }) => ({ path: p, sha256 }))));
  return bad.length ? 2 : 0;
}

function verifyOne(root, given, { on, keep }) {
  let read;
  try { read = readWorkpaper(path.resolve(given)); } catch (e) { unread(`${given} ${e.code ? `cannot be read (${why(e)})` : e.message}`); return 2; }
  const { findings, unmeasured } = read.problems.length ? { findings: read.problems, unmeasured: [] } : verifyWorkpaper(read.doc, { root, on });
  for (const f of findings) say(`${given}: ${f}`);
  for (const u of unmeasured) unread(`${given}: ${u}`);
  if (findings.length) return 1;
  if (unmeasured.length) return 2;
  if (keep) {
    const kept = keepWorkpaper(root, read.doc);
    if (kept.problem) { say(`${given}: ${kept.problem}`); return 1; }
    say(`kept as ${path.relative(root, kept.file)}`);
  }
  say(`${given}: made from the files it names, which have not changed. This does not say that the work is right.`);
  return 0;
}

const opt = parse(process.argv.slice(2));
if (!opt) { console.error(USAGE); process.exitCode = 2; } else {
  const root = projectRoot(process.cwd());
  const codes = opt.inputs ? [inputs(root, opt.files)] : opt.files.map((f) => verifyOne(root, f, opt));
  process.exitCode = codes.includes(1) ? 1 : Math.max(...codes);
}
