#!/usr/bin/env node
/**
 * The log of what an investigation collected: who, when, from where, and the fingerprint of each file.
 *
 *   node evidence-log.mjs add <case folder> <file> --collector "<person>" --source "<where it came from>" [--last <fingerprint>]
 *   node evidence-log.mjs check <case folder> --last <fingerprint>
 *
 * The log is <case folder>/evidence-log.jsonl. Each line holds the fingerprint of the line before, so a change in the
 * middle shows in the next line. Nothing follows the LAST line: a change in it, or lines taken off the end, show only
 * against the last fingerprint, which `add` prints and a person notes somewhere else. Without --last the answer is 2,
 * and `add` asks for it too from the second file on: otherwise a new line would hide what was taken off before it.
 * Files are named from the case folder and must lie in it: copy them there first. A file of the folder that is not in the
 * log is named. Exit 0: every line and file is as it was collected. 1: one is not, and it is named. 2: could not measure.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const LOG = 'evidence-log.jsonl';
const FIELDS = ['seq', 'time', 'collector', 'source', 'path', 'sha256', 'previous'];
const START = '0'.repeat(64);
const USAGE = `usage: evidence-log.mjs add <case folder> <file> --collector "<person>" --source "<where it came from>" [--last <fingerprint>]
       evidence-log.mjs check <case folder> --last <fingerprint>`;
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

const problemsIn = (folder, lines) => lines.flatMap((text, i) => lineProblems(folder, text, i + 1, i ? hash(lines[i - 1]) : START).map((p) => `line ${i + 1} ${p}`));

/** The files of the case folder that no line of the log names. */
function notLogged(folder, lines) {
  const known = new Set([LOG, ...lines.map((l) => { try { return String(JSON.parse(l).path); } catch { return ''; } })]);
  return fs.readdirSync(folder, { recursive: true, withFileTypes: true }).filter((e) => !e.isDirectory())
    .map((e) => path.relative(folder, path.join(e.parentPath, e.name)).split(path.sep).join('/')).filter((f) => !known.has(f)).sort();
}

function check(folder, last) {
  const lines = readLines(folder);
  if (!lines.length) return unread(`${LOG} has no line`);
  const found = problemsIn(folder, lines);
  if (last && hash(lines.at(-1)) !== last.toLowerCase()) found.push('the log does not end with the fingerprint you noted: the last line was changed, or lines were added or taken off');
  for (const f of found) console.log(f);
  for (const f of notLogged(folder, lines)) console.log(`note: ${oneLine(f)} is in the folder and not in the log`);
  if (found.length) return 1;
  if (!last) return unread(`the end of the log: give --last <the fingerprint you noted when the last file was added>. The ${lines.length} lines follow from each other, and the log now ends with ${hash(lines.at(-1))}`);
  console.log(`${lines.length} file${lines.length === 1 ? '' : 's'} as collected. Last fingerprint: ${hash(lines.at(-1))}`);
  console.log('This says that nothing changed since it was collected, not that it was collected well or that it proves anything.');
  return 0;
}

function add(folder, name, { collector, source, last }) {
  const file = locate(folder, name);
  if (file.problem) return unread(`${name} ${file.problem}`);
  if (file.rel === LOG) return unread('the log does not list itself');
  const log = path.join(folder, LOG);
  const lines = fs.existsSync(log) ? readLines(folder) : [];
  if (problemsIn(folder, lines).length) return unread('nothing is added to a log that is broken');
  if (lines.length && !last) return unread(`the end of the log before this file: give --last <the fingerprint you noted when the last file was added>`);
  if (lines.length && hash(lines.at(-1)) !== last.toLowerCase()) return unread('nothing is added: the log does not end with the fingerprint you noted, so its last line was changed, or lines were added or taken off');
  if (!lines.length && last) return unread('nothing is added: you noted a fingerprint, and the log has no line');
  const row = { seq: lines.length + 1, time: new Date().toISOString(), collector, source, path: file.rel, sha256: hash(fs.readFileSync(file.real)), previous: lines.length ? hash(lines.at(-1)) : START };
  fs.appendFileSync(log, `${JSON.stringify(row)}\n`);
  console.log(`line ${row.seq}: ${oneLine(file.rel)}. Last fingerprint: ${hash(JSON.stringify(row))}`);
  return 0;
}

function main([verb, folder, ...rest]) {
  if (verb === 'check' && folder && (!rest.length || (rest.length === 2 && rest[0] === '--last' && /^[0-9a-f]{64}$/i.test(rest[1])))) return check(folder, rest[1]);
  const [file, a, collector, b, source, c, last] = rest;
  if (verb !== 'add' || !file || a !== '--collector' || !collector?.trim() || b !== '--source' || !source?.trim() || ![5, 7].includes(rest.length) || (rest.length === 7 && (c !== '--last' || !/^[0-9a-f]{64}$/i.test(last)))) { console.error(USAGE); return 2; }
  return add(folder, file, { collector, source, last });
}

try { process.exitCode = main(process.argv.slice(2)); } catch (e) { process.exitCode = unread(e.code ? `the case folder or its log cannot be read (${e.code})` : e.message); }
