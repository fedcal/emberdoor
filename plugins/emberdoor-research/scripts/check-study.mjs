#!/usr/bin/env node
/**
 * Before the first answer and after the last one: is a study complete, and do its answers stay where they belong?
 *
 *   node check-study.mjs --study <row id> [--answers <file.csv or .txt>]... [--report <file>]... [--root <project>]
 *
 * Reads the registers `studies` and `study-questions` (`emberdoor register check` judges each row; run it too). This looks
 * at what a row cannot show: a question that serves none of the objectives, an answers file that git keeps, and an
 * answer copied word for word into a report. What it finds in a report is named by line; the answer is never printed.
 * Exit 0: nothing found. 1: something is. 2: could not measure.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { parseCsv } from '../lib/csv.mjs';
import { stateBase } from '../lib/state-folders.mjs';

const USAGE = 'usage: check-study.mjs --study <row id> [--answers <file>]... [--report <file>]... [--root <project>]';
/** Shorter answers ("yes", "too expensive") are said by many and copied by nobody. */
const COPIED = 5;
const oneLine = (s) => String(s).replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ').slice(0, 200);
const words = (s) => String(s).toLowerCase().normalize('NFKC').match(/[\p{L}\p{N}]+/gu) ?? [];

function parse(argv) {
  const opt = { root: '.', answers: [], report: [] };
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i].slice(2);
    if (!['--study', '--answers', '--report', '--root'].includes(argv[i]) || !argv[i + 1]) return null;
    if (Array.isArray(opt[name])) opt[name].push(argv[i + 1]); else opt[name] = argv[i + 1];
  }
  return opt.study && (!opt.report.length || opt.answers.length) ? opt : null;
}

function rowsOf(root, id) {
  const file = path.join(stateBase(root), 'registers', `${id}.json`);
  if (!fs.existsSync(file)) throw new Error(`the register ${id} is not there (it is read as JSON)`);
  const doc = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  if (doc?.register !== id || !Array.isArray(doc.rows)) throw new Error(`the register ${id} has no rows`);
  return doc.rows;
}

/** Is the file kept by git? null when git cannot say. */
function tracked(file) {
  const r = spawnSync('git', ['ls-files', '--error-unmatch', '--', path.basename(file)], { cwd: path.dirname(file), encoding: 'utf8', timeout: 20_000, env: { ...process.env, LC_ALL: 'C' } });
  if (r.status === 0) return true;
  return r.status === 1 || /not a git repository/.test(r.stderr ?? '') ? false : null;
}

/** Each answer long enough to be recognised, as a string of words. */
function answersIn(file) {
  const text = fs.readFileSync(file, 'utf8');
  const table = path.extname(file).toLowerCase() === '.csv' ? parseCsv(text) : { rows: text.split(/\r?\n/).map((line) => ({ line })) };
  if (table.error) throw new Error(`${file}: ${table.error}`);
  return [...new Set(table.rows.flatMap((r) => Object.values(r)).map(words).filter((w) => w.length >= COPIED).map((w) => ` ${w.join(' ')} `))];
}

/** The lines of a report where an answer starts. */
function copies(file, answers) {
  const at = [];
  const all = fs.readFileSync(file, 'utf8').split(/\r?\n/).flatMap((line, i) => words(line).map((word) => ({ word, line: i + 1 })));
  let joined = ' ';
  const starts = all.map(({ word, line }) => { const from = joined.length - 1; joined += `${word} `; return { from, line }; });
  const lineAt = new Map(starts.map((s) => [s.from, s.line]));
  for (const answer of answers) for (let i = joined.indexOf(answer); i >= 0; i = joined.indexOf(answer, i + 1)) at.push(lineAt.get(i));
  return [...new Set(at)].sort((a, b) => a - b);
}

function check(opt) {
  const root = path.resolve(opt.root);
  const study = rowsOf(root, 'studies').find((r) => r?.id === opt.study);
  if (!study) throw new Error(`no study ${opt.study} is recorded`);
  const questions = rowsOf(root, 'study-questions').filter((q) => q?.study === opt.study);
  if (!questions.length) throw new Error(`the study ${opt.study} has no question`);
  const goals = new Set((Array.isArray(study.objectives) ? study.objectives : []).map((o) => words(o).join(' ')));
  if (!goals.size) throw new Error(`the study ${opt.study} has no objective`);
  const findings = questions.filter((q) => !goals.has(words(q.serves).join(' '))).map((q) => `question ${oneLine(q.id)} serves none of the objectives of the study`);
  const unmeasured = [];
  for (const file of opt.answers) {
    const kept = tracked(path.resolve(file));
    if (kept === null) unmeasured.push(`git could not say whether it keeps ${file}`);
    else if (kept) findings.push(`${file}: git keeps the raw answers. Take the file out, and remember that the history still has it`);
  }
  const answers = opt.answers.flatMap(answersIn);
  if (opt.report.length && !answers.length) unmeasured.push('no answer is long enough to look for in a report');
  for (const file of opt.report) for (const line of copies(file, answers)) findings.push(`${file}:${line}  an answer of a participant, word for word`);
  return { findings, unmeasured };
}

function main(argv) {
  const opt = parse(argv);
  if (!opt) { console.error(USAGE); return 2; }
  let r;
  try { r = check(opt); } catch (e) { console.error(`could not measure: ${oneLine(e.code ? `a file cannot be read (${e.code})` : e.message)}`); return 2; }
  for (const f of r.findings) console.log(oneLine(f));
  for (const u of r.unmeasured) console.error(`could not measure: ${oneLine(u)}`);
  if (r.unmeasured.length) return 2;
  if (r.findings.length) return 1;
  console.log(`Nothing found${opt.report.length ? '' : '. No report was given, so none was read'}. A participant can still be recognised from an answer told in other words.`);
  return 0;
}

process.exitCode = main(process.argv.slice(2));
