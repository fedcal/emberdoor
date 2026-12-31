#!/usr/bin/env node
/**
 * The log of what an investigation collected: who, when, from where, and the fingerprint of each file.
 *
 *   node evidence-log.mjs add <case folder> <file> --collector "<person>" --source "<where it came from>"
 *   node evidence-log.mjs check <case folder>
 *
 * The log is <case folder>/evidence-log.jsonl. Each line holds the fingerprint of the line before, so a line changed, taken
 * out or moved afterwards shows. Whoever can rewrite the file can rewrite every line: note the last fingerprint, which
 * both commands print, somewhere else. Files are named from the case folder and must lie in it: copy them there first.
 * Exit 0: every line and file is as it was collected. 1: one is not, and it is named. 2: could not measure.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const LOG = 'evidence-log.jsonl';
const FIELDS = ['seq', 'time', 'collector', 'source', 'path', 'sha256', 'previous'];
const START = '0'.repeat(64);
const USAGE = `usage: evidence-log.mjs add <case folder> <file> --collector "<person>" --source "<where it came from>"
       evidence-log.mjs check <case folder>`;
const hash = (data) => crypto.createHash('sha256').update(data).digest('hex');
const oneLine = (s) => String(s).replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ').slice(0, 200);
const unread = (s) => { console.error(`could not measure: ${oneLine(s)}`); return 2; };

/** The file inside the case folder, links resolved, or the reason why it cannot be used. */
function locate(folder, rel) {
  let real;
  try { real = fs.realpathSync(path.resolve(folder, rel)); } catch { return { problem: 'is not there' }; }
  const inside = path.relative(fs.realpathSync(folder), real);
  if (!inside || inside.startsWith('..') || path.isAbsolute(inside)) return { problem: 'is outside the case folder' };
  return fs.statSync(real).isFile() ? { real, rel: inside.split(path.sep).join('/') } : { problem: 'is not a file' };
}

const readLines = (folder) => fs.readFileSync(path.join(folder, LOG), 'utf8').split('\n').filter((l) => l.trim() !== '');

function lineProblems(folder, text, n, previous) {
  let row;
  try { row = JSON.parse(text); } catch { return ['is not JSON']; }
  const empty = FIELDS.filter((f) => row?.[f] === undefined || row[f] === null || String(row[f]).trim() === '');
  if (empty.length) return [`has no ${empty.join(', ')}`];
  const out = [];
  if (row.seq !== n) out.push(`says it is number ${oneLine(row.seq)}`);
  if (Number.isNaN(Date.parse(row.time))) out.push('has a time that is not one');
  if (row.previous !== previous) out.push('does not follow from the line before: one of them was changed, moved or taken out');
  const file = locate(folder, String(row.path));
  if (file.problem) out.push(`${oneLine(row.path)} ${file.problem}`);
  else if (hash(fs.readFileSync(file.real)) !== row.sha256) out.push(`${oneLine(row.path)} changed after it was collected`);
  return out;
}

function check(folder) {
  const lines = readLines(folder);
  if (!lines.length) return unread(`${LOG} has no line`);
  const found = lines.flatMap((text, i) => lineProblems(folder, text, i + 1, i ? hash(lines[i - 1]) : START).map((p) => `line ${i + 1} ${p}`));
  for (const f of found) console.log(f);
  if (found.length) return 1;
  console.log(`${lines.length} file${lines.length === 1 ? '' : 's'} as collected. Last fingerprint: ${hash(lines.at(-1))}`);
  console.log('This says that nothing changed since it was collected, not that it was collected well or that it proves anything.');
  return 0;
}

function add(folder, name, { collector, source }) {
  const file = locate(folder, name);
  if (file.problem) return unread(`${name} ${file.problem}`);
  if (file.rel === LOG) return unread('the log does not list itself');
  const log = path.join(folder, LOG);
  const lines = fs.existsSync(log) ? readLines(folder) : [];
  if (lines.length && check(folder) !== 0) return unread('nothing is added to a log that is broken');
  const row = { seq: lines.length + 1, time: new Date().toISOString(), collector, source, path: file.rel, sha256: hash(fs.readFileSync(file.real)), previous: lines.length ? hash(lines.at(-1)) : START };
  fs.appendFileSync(log, `${JSON.stringify(row)}\n`);
  console.log(`line ${row.seq}: ${oneLine(file.rel)}. Last fingerprint: ${hash(JSON.stringify(row))}`);
  return 0;
}

function main([verb, folder, ...rest]) {
  if (verb === 'check' && folder && !rest.length) return check(folder);
  const [file, a, collector, b, source] = rest;
  if (verb !== 'add' || !file || a !== '--collector' || !collector?.trim() || b !== '--source' || !source?.trim() || rest.length !== 5) { console.error(USAGE); return 2; }
  return add(folder, file, { collector, source });
}

try { process.exitCode = main(process.argv.slice(2)); } catch (e) { process.exitCode = unread(e.code ? `the case folder or its log cannot be read (${e.code})` : e.message); }
