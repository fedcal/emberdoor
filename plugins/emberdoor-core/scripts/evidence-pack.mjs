#!/usr/bin/env node
/**
 * The files behind the work of an engagement, copied into one folder with the fingerprint of each.
 *
 *   node evidence-pack.mjs --engagement <id> --out <folder> [--period <period>] [--on YYYY-MM-DD]   makes it
 *   node evidence-pack.mjs --verify <folder>                                                       compares it
 *   node evidence-pack.mjs --index <index.json>            an evidence-index.v1 against the files of the project
 *
 * It takes the kept workpapers (workpaper-verify.mjs --keep) and copies what they name. Nothing leaves the machine: the
 * folder may hold private records, so where it goes is for you to decide. Exit 0: made, or nothing changed. 1: a file
 * changed, is not there or is not in the index. 2: could not measure, or an input is missing
 * while the folder is being made (REQ-CONS-FIN-006, 3); nothing was made. The fingerprint of the index
 * is printed: keep it apart from the folder, since whoever can change a file can also change the index.
 */
import fs from 'node:fs';
import path from 'node:path';

import { projectRoot } from '../lib/emberdoor.mjs';
import { indexFindings, planPack, readIndex, strangers, writePack } from '../lib/evidence-index.mjs';
import { why } from '../lib/read-whole.mjs';
import { brief, isDate } from '../lib/register-values.mjs';
import { today } from '../lib/registers.mjs';
import { fingerprint } from '../lib/workpaper.mjs';

const USAGE = `usage: evidence-pack.mjs --engagement <id> --out <folder> [--period <period>] [--on YYYY-MM-DD]
       evidence-pack.mjs --verify <folder> | --index <index.json>`;
const NAMES = ['engagement', 'out', 'period', 'on', 'verify', 'index'];
const say = (s) => console.log(brief(s));
const unread = (s) => { console.error(`could not measure: ${brief(s)}`); return 2; };

function parse(argv) {
  const opt = {};
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i].slice(2);
    if (!argv[i].startsWith('--') || !NAMES.includes(name) || !argv[i + 1]) return null;
    opt[name] = argv[i + 1];
  }
  const modes = ['engagement', 'verify', 'index'].filter((m) => opt[m]);
  return modes.length === 1 && Boolean(opt.engagement) === Boolean(opt.out) && isDate(opt.on ?? today()) ? { on: today(), ...opt } : null;
}

function build(root, opt) {
  const out = path.resolve(opt.out);
  if (fs.existsSync(out)) return unread(`${opt.out} is already there: a pack is made once, in a new folder`);
  const plan = planPack(root, opt);
  if (plan.code) {
    plan.findings.forEach(say);
    plan.unmeasured.forEach(unread);
    say('Nothing was made.');
    return plan.code;
  }
  writePack(out, root, plan, opt.on);
  say(`${opt.out}: ${plan.rows.length} files of ${plan.papers} workpaper${plan.papers === 1 ? '' : 's'}`);
  for (const d of plan.openDecisions) say(`still open: ${d}`);
  say(`fingerprint of index.json: ${fingerprint(out, 'index.json').sha256}`);
  return 0;
}

function compare(file, root, { folder = null } = {}) {
  let read;
  try { read = readIndex(file); } catch (e) { return unread(`${path.basename(file)} ${e.code ? `cannot be read (${why(e)})` : e.message}`); }
  if (read.problems.length) { for (const p of read.problems) say(p); return 1; }
  const { findings, unmeasured: unsure, bare } = indexFindings(read.doc, root);
  // A pack is made with a fingerprint for each file: one that has none was taken out, and nothing can be said about the file.
  const unmeasured = folder ? [...unsure, ...bare.map((f) => `${f}: the index has no fingerprint of it, so it was not compared`)] : unsure;
  const all = folder ? [...findings, ...strangers(folder, read.doc).map((f) => `${f} is not in the index`)] : findings;
  for (const f of all) say(f);
  for (const u of unmeasured) unread(u);
  if (all.length) return 1;
  if (unmeasured.length) return 2;
  const { rows, rollup } = read.doc;
  const count = (state) => rows.filter((r) => r.state === state).length;
  if (!rows.length) say('The index has no row, so there was no file to compare.');
  else say(`${rollup}: ${count('present')} present, ${count('attested')} attested, ${rows.length - count('present') - count('attested')} other. ${bare.length ? `${bare.length} without a fingerprint: they are there, and whether they changed is not known.` : 'No file differs from the index.'}`);
  if (folder) say(`fingerprint of index.json: ${fingerprint(root, 'index.json').sha256}`);
  console.log(read.doc.statement);
  return 0;
}

const opt = parse(process.argv.slice(2));
if (!opt) { console.error(USAGE); process.exitCode = 2; } else {
  try {
    if (opt.engagement) process.exitCode = build(projectRoot(process.cwd()), opt);
    else if (opt.index) process.exitCode = compare(path.resolve(opt.index), projectRoot(process.cwd()));
    else { const folder = path.resolve(opt.verify); process.exitCode = compare(path.join(folder, 'index.json'), folder, { folder }); }
  } catch (e) { process.exitCode = unread(e.code ? `a file cannot be read or written (${why(e)})` : e.message); }
}
