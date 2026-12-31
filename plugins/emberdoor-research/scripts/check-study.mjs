#!/usr/bin/env node
/**
 * Before the first answer and after the last one: is a study complete, and do its answers stay where they belong?
 *
 *   node check-study.mjs --study <row id> [--answers <file.csv or .txt>]... [--report <file>]... [--root <project>]
 *
 * Reads the registers `studies` and `study-questions` (`emberdoor register check` judges each row; run it too). This looks
 * at what a row cannot show: a question that serves none of the objectives, an answers file that git keeps, and in a
 * report: an e-mail address, a telephone number, a name or contact from a column of the answers file, an answer of
 * three words or more copied word for word, and a quotation of any length that is in an answer. What it finds is named by
 * line and never printed. It does not know a name that is in no such column, or an answer told in other words: it says
 * what it looked for, never that a participant is safe. Exit 0: none of that was found. 1: something was. 2: could not measure.
 */
import fs from 'node:fs';
import path from 'node:path';

import { parseCsv } from '../lib/csv.mjs';
import { runGit } from '../lib/safe-git.mjs';
import { stateBase } from '../lib/state-folders.mjs';

const USAGE = 'usage: check-study.mjs --study <row id> [--answers <file>]... [--report <file>]... [--root <project>]';
/** Shorter answers ("yes", "too expensive") are said by many: they are looked for only between quotation marks. */
const COPIED = 3;
/** Columns that say who somebody is. A participant code, with a digit in it, is what a report should use. */
const WHO = /^(full |first |last |sur|user ?)?name$|^(nome|cognome|nominativo|nome e cognome|participant|partecipante|intervistat[oa]|respondent|interviewee|contact|contatto|e-?mail|mail|phone|telephone|telefono|cellulare|address|indirizzo)( address)?$/i;
const EMAIL = /[\p{L}\p{N}._%+-]{1,64}@[\p{L}\p{N}-]{1,63}(?:\.[\p{L}\p{N}-]{1,63}){1,5}/u;
const PHONE = /(?<![\p{L}\p{N}.,-])(?:\+\d{1,3}[\s.-]?|\(?0\d{1,4}\)?[\s./-]?|3\d{2}[\s.-])\d(?:[\s.-]?\d){5,11}(?![\p{L}\p{N}-])/u;
const QUOTED = /["\u201c\u201e\u00ab]([^"\u201c\u201d\u00ab\u00bb]{2,600})["\u201d\u201c\u00bb]/gu;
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

/** The folders from `dir` up to the root of the disk. */
const upwards = (dir) => (path.dirname(dir) === dir ? [dir] : [dir, ...upwards(path.dirname(dir))]);

/** Is the file kept by git? null when git cannot say. */
function tracked(file) {
  const dir = path.dirname(file);
  try {
    runGit(dir, ['--literal-pathspecs', 'ls-files', '--error-unmatch', '--', path.basename(file)], { timeoutMs: 20_000 });
    return true;
  } catch (err) {
    if (err.status === 1) return false; // a repository that does not know the file
    try { return upwards(fs.realpathSync(dir)).some((d) => fs.existsSync(path.join(d, '.git'))) ? null : false; } catch { return null; }
  }
}

/** What the answers file holds: the answers, and who gave them when a column says so. */
function answersIn(file) {
  const text = fs.readFileSync(file, 'utf8');
  if (path.extname(file).toLowerCase() !== '.csv') return { answers: text.split(/\r?\n/).map(words), people: [], columns: [] };
  const { header, rows, error } = parseCsv(text);
  if (error) throw new Error(`${file}: ${error}`);
  const columns = header.filter((h) => WHO.test(h.trim()));
  const people = rows.flatMap((r) => columns.map((c) => String(r[c] ?? ''))).filter((v) => !/\d/.test(v) || v.includes('@')).map(words).filter((w) => w.join('').length > 2);
  return { answers: rows.flatMap((r) => header.filter((h) => !columns.includes(h)).map((h) => words(r[h]))), people, columns };
}

const phrase = (list) => ` ${list.join(' ')} `;
const lineOf = (text, at) => text.slice(0, at).split('\n').length;

/** The places of a report that say who somebody is or what they said: [{ line, what }]. */
function found(file, { answers, people }) {
  const text = fs.readFileSync(file, 'utf8').replace(/\r\n?/g, '\n');
  const all = text.split('\n').flatMap((line, i) => words(line).map((word) => ({ word, line: i + 1 })));
  let joined = ' ';
  const lineAt = new Map(all.map(({ word, line }) => { const from = joined.length - 1; joined += `${word} `; return [from, line]; }));
  const places = (list, what) => {
    const at = [];
    for (const p of new Set(list.map(phrase))) for (let i = joined.indexOf(p); i >= 0; i = joined.indexOf(p, i + 1)) at.push({ line: lineAt.get(i), what });
    return at;
  };
  // Somebody called by one of their names is named too: "Rossi" for "Maria Rossi".
  const names = people.flatMap((w) => [w, ...(w.length > 1 && w.length < 5 ? w.filter((x) => x.length > 3).map((x) => [x]) : [])]);
  const said = answers.filter((w) => w.length).map(phrase);
  const quotes = [...text.matchAll(QUOTED)].filter((m) => { const w = words(m[1]); return w.length > 1 && said.some((x) => x.includes(phrase(w))); });
  const lines = (re, what) => text.split('\n').flatMap((line, i) => (re.test(line) ? [{ line: i + 1, what }] : []));
  const out = [
    ...lines(EMAIL, 'an e-mail address'), ...lines(PHONE, 'what looks like a telephone number'), ...places(names, 'the name or contact of a participant'),
    ...places(answers.filter((w) => w.length >= COPIED), 'an answer of a participant, word for word'),
    ...quotes.map((m) => ({ line: lineOf(text, m.index), what: 'an answer of a participant, word for word' })),
  ];
  return [...new Map(out.map((x) => [`${x.line} ${x.what}`, x])).values()].sort((x, y) => x.line - y.line);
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
  const read = opt.answers.map(answersIn);
  const known = { answers: read.flatMap((r) => r.answers), people: read.flatMap((r) => r.people) };
  if (opt.report.length && !known.answers.some((w) => w.length >= COPIED)) unmeasured.push(`no answer has ${COPIED} words or more, so there is nothing to look for in a report`);
  for (const file of opt.report) for (const { line, what } of found(file, known)) findings.push(`${file}:${line}  ${what}`);
  return { findings, unmeasured, columns: read.flatMap((r) => r.columns) };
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
  console.log('Each question serves an objective, and git keeps no answers file that was named.');
  if (!opt.report.length) { console.log('No report was given, so none was read.'); return 0; }
  console.log(`Looked for in the report: e-mail addresses, telephone numbers, answers of ${COPIED} words or more and quoted parts of an answer${r.columns.length ? `, and the values of ${r.columns.join(', ')}` : ''}. None of these is in it.`);
  if (!r.columns.length) console.log('The answers name nobody in a column of their own, so names were NOT looked for.');
  console.log('A person must still read the report: somebody can be recognised from a name this does not know, a job, a place, or an answer told in other words.');
  return 0;
}

process.exitCode = main(process.argv.slice(2));
