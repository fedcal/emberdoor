#!/usr/bin/env node
/**
 * Before the first answer and after the last one: is a study complete, and do its answers stay where they belong?
 *
 *   node check-study.mjs --study <row id> [--answers <file.csv or .txt>]... [--report <file>]... [--no-names-in <column>]... [--root <project>]
 *
 * Reads the registers `studies` and `study-questions` (`emberdoor register check` judges each row; run it too). This looks
 * at what a row cannot show: a question that serves none of the objectives, an answers file that git keeps, and in a
 * report: an e-mail address, a telephone number, a name or contact from a column of the answers file, an answer of
 * three words or more copied word for word, and a quotation of two words or more that is in an answer. What it finds is
 * named by line and never printed.
 *
 * Every column of the answers is known or the answer is 2. A column is known when its heading speaks of a person (its
 * values are looked for), when it is a question of the study (its id or its text), when it is on the short list HARMLESS,
 * or when you say with --no-names-in that a person looked and it names nobody; a heading that speaks of a person cannot
 * be cleared so: give the column another heading. A text file has no columns, so with a
 * report it is 2 as well. An answer told in other words is not seen: it says what it looked for, never that a participant
 * is safe. Exit 0: none of that was found. 1: something was. 2: could not measure.
 */
import fs from 'node:fs';
import path from 'node:path';

import { parseCsv } from '../lib/csv.mjs';
import { runGit } from '../lib/safe-git.mjs';
import { stateBase } from '../lib/state-folders.mjs';

const USAGE = 'usage: check-study.mjs --study <row id> [--answers <file>]... [--report <file>]... [--no-names-in <column>]... [--root <project>]';
/** Shorter answers ("yes", "too expensive") are said by many: they are looked for only between quotation marks. */
const COPIED = 3;
/** A heading with one of these words speaks of a person. A participant code, such as P01, is what a report should use. */
const WHO = /^(\p{L}*name|names|nom[ei]|cognom[ei]|nominativ[oi]|participants?|partecipant[ei]|intervistat[oaie]|respondents?|interviewees?|persons?|person[ae]|users?|utent[ei]|contacts?|contatt[oi]|e?mails?|phones?|telephones?|mobile|cell|cellular[ei]|telefon[oi]|tel|whatsapp|address(es)?|indirizz[oi]|handle|nickname)$/u;
/** Whole headings that say what a thing is and not who: the closed list. Any other one is named and not measured. */
const HARMLESS = new Set(['id', 'nr', 'no', 'n', 'number', 'numero', 'code', 'codice', 'row', 'riga', 'date', 'data', 'day', 'giorno', 'time', 'ora', 'timestamp', 'submitted at', 'created at', 'started at', 'completed at',
  'start time', 'end time', 'start date', 'end date', 'completed', 'completato', 'duration', 'durata', 'language', 'lingua', 'age', 'et\u00e0', 'age group', 'score', 'punteggio', 'rating', 'voto', 'nps',
  'answer', 'answers', 'response', 'risposta', 'risposte', 'question', 'domanda', 'comment', 'comments', 'commento', 'commenti', 'note', 'notes', 'segment', 'segmento', 'status', 'stato', 'consent', 'consenso', 'version']);
const PARTICLES = new Set(['di', 'de', 'da', 'del', 'la', 'le', 'lo', 'li', 'el', 'al', 'van', 'von', 'der', 'den', 'dos', 'das', 'bin', 'ben']);
const EMAIL = /[\p{L}\p{N}._%+-]{1,64}@[\p{L}\p{N}-]{1,63}(?:\.[\p{L}\p{N}-]{1,63}){1,5}/u;
/** Days are taken out first; then eight digits or more in one run, whatever stands between them, are a telephone number. */
const DAY = /(?<!\d)(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|(?:19|20)\d\d ?[/-] ?(?:19|20)\d\d|(?:19|20)\d\d(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01]))(?!\d)/g;
/** A number with a thing counted after it is an amount: "12345678 visits". */
const COUNTED = /^\s?(?:\u20ac|\$|\u00a3|%|(?:eur|euro|usd|gbp|chf|visits?|visite|users?|utenti|views?|requests?|records?|rows?|righe|people|persone|customers?|clienti|orders?|ordini|downloads?|sessions?|units?|bytes?|kb|mb|gb)(?![\p{L}\p{N}]))/iu;
const RUN = /(?<![\p{L}\p{N}])[+(]{0,2}\d(?:(?![.,] )[ \u00a0().,/-]{0,3}\d){6,24}(?![\p{L}\p{N}])/gu;
const AMOUNT = /^\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?$/;
const QUOTED = /["\u201c\u201e\u00ab]([^"\u201c\u201d\u00ab\u00bb]{2,600})["\u201d\u201c\u00bb]|(?<![\p{L}\p{N}])['\u2018]((?:[^'\u2018\u2019\n]|['\u2019](?=\p{L})){2,600})['\u2019](?!\p{L})/gu;
const oneLine = (s) => String(s).replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ').slice(0, 200);
const words = (s) => String(s).toLowerCase().normalize('NFKC').match(/[\p{L}\p{N}]+/gu) ?? [];

function parse(argv) {
  const opt = { root: '.', answers: [], report: [], 'no-names-in': [] };
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i].slice(2);
    if (!['--study', '--answers', '--report', '--no-names-in', '--root'].includes(argv[i]) || !argv[i + 1]) return null;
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

const inRepository = (dir) => fs.existsSync(path.join(dir, '.git')) || (path.dirname(dir) !== dir && inRepository(path.dirname(dir)));

/** Is the file kept by git? null when git cannot say. */
function tracked(file) {
  const dir = path.dirname(file);
  if (!inRepository(dir)) return false;
  try { runGit(dir, ['ls-files', '--error-unmatch', '--', path.basename(file)], { timeoutMs: 20_000 }); return true; } catch (e) { return e.status === 1 ? false : null; }
}

/** P01, user-12: a code. The word in front of the digits is short, or the same for several people. */
function isCode(value, all) {
  const front = (v) => /^(\p{L}*)[\s_#.-]*\d+$/u.exec(v.trim())?.[1].toLowerCase();
  const own = front(value);
  return own !== undefined && (own.length <= 3 || all.filter((v) => front(v) === own).length > 1);
}

/** What the answers file holds: the answers, who gave them, and the columns nobody can vouch for. */
function answersIn(file, questions, cleared) {
  const text = fs.readFileSync(file, 'utf8');
  if (path.extname(file).toLowerCase() !== '.csv') return { answers: text.split(/\r?\n/).map(words), people: [], columns: [], kept: [], strange: [`${file} has no columns, so whether it names anybody is not known: give the answers as CSV`] };
  const { header, rows, error } = parseCsv(text);
  if (error) throw new Error(`${file}: ${error}`);
  if (new Set(header).size < header.length) throw new Error(`${file}: two columns have the same heading`);
  const key = (h) => words(h).join(' ');
  const columns = header.filter((h) => words(h).some((w) => WHO.test(w)));
  const known = new Set([...questions, ...cleared, ...HARMLESS]);
  const kept = columns.filter((h) => cleared.has(key(h))).map((h) => `${file}: the heading "${oneLine(h).slice(0, 80)}" speaks of a person, so --no-names-in does not clear it and its values were looked for. If it names nobody, give the column another heading`);
  const strange = header.filter((h) => !columns.includes(h) && !known.has(key(h))).map((h) => `${file}: the column "${oneLine(h).slice(0, 80)}" is not known, so its values were not looked for as names. Name it after its question, or look at it and say --no-names-in "<column>"`);
  const people = columns.flatMap((c) => { const all = rows.map((r) => String(r[c] ?? '')).filter((v) => v.trim()); return all.filter((v) => !isCode(v, all) && !/^.{1,2}@/.test(v.trim())).map((v) => v.split('@')[0]); });
  return { answers: rows.flatMap((r) => header.map((h) => words(r[h]))), people, columns, strange, kept };
}

const phrase = (list) => ` ${list.join(' ')} `;
const lineOf = (text, at) => text.slice(0, at).split('\n').length;
const telephones = (line) => [...line.replace(DAY, ' | ').matchAll(RUN)].some(({ 0: m, index, input }) => {
  if (/^\d+$/.test(m) && COUNTED.test(input.slice(index + m.length))) return false;
  const count = m.replace(/\D/g, '').length;
  return (count >= 8 && count <= 15 && !(count < 12 && AMOUNT.test(m))) || /^\d{3}[ -]\d{4}$/.test(m);
});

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
  // Somebody called by one of their names is named too: "Rossi" for "Maria Rossi". A short one only with its capital: "Gil".
  const whole = people.map(words).filter((w) => w.join('').length > 2);
  const parts = whole.filter((w) => w.length > 1 && w.length < 5 && !w.some((x) => /\d/.test(x))).flat().filter((x) => !PARTICLES.has(x));
  const short = new Set(parts.filter((x) => x.length > 1 && x.length < 4));
  const capitals = [...text.matchAll(/(?<![\p{L}\p{N}])\p{Lu}\p{L}{1,2}(?![\p{L}\p{N}])/gu)].filter((m) => short.has(m[0].toLowerCase()));
  const said = answers.filter((w) => w.length).map(phrase);
  const quotes = [...text.matchAll(QUOTED)].filter((m) => { const w = words(m[1] ?? m[2]); return w.length > 1 && said.some((x) => x.includes(phrase(w))); });
  const lines = (test, what) => text.split('\n').flatMap((line, i) => (test(line) ? [{ line: i + 1, what }] : []));
  const out = [
    ...lines((l) => EMAIL.test(l), 'an e-mail address'), ...lines(telephones, 'what looks like a telephone number'),
    ...places([...whole, ...parts.filter((x) => x.length > 3).map((x) => [x])], 'the name or contact of a participant'),
    ...capitals.map((m) => ({ line: lineOf(text, m.index), what: 'the name or contact of a participant' })),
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
  const own = new Set(questions.flatMap((q) => [q.id, q.question]).map((x) => words(x ?? '').join(' ')).filter(Boolean));
  const read = opt.answers.map((f) => answersIn(f, own, new Set(opt['no-names-in'].map((c) => words(c).join(' ')))));
  const known = { answers: read.flatMap((r) => r.answers), people: read.flatMap((r) => r.people) };
  if (opt.report.length && !known.answers.some((w) => w.length >= COPIED)) unmeasured.push(`no answer has ${COPIED} words or more, so there is nothing to look for in a report`);
  if (opt.report.length) unmeasured.push(...read.flatMap((x) => x.strange));
  if (opt.report.length && known.people.some((v) => words(v).join('').length < 3)) unmeasured.push('a name of one or two letters, or in signs that are not letters, was not looked for');
  for (const file of opt.report) for (const { line, what } of found(file, known)) findings.push(`${file}:${line}  ${what}`);
  return { findings, unmeasured, columns: read.flatMap((r) => r.columns), notes: read.flatMap((r) => r.kept) };
}

function main(argv) {
  const opt = parse(argv);
  if (!opt) { console.error(USAGE); return 2; }
  let r;
  try { r = check(opt); } catch (e) { console.error(`could not measure: ${oneLine(e.code ? `a file cannot be read (${e.code})` : e.message)}`); return 2; }
  for (const f of r.findings) console.log(oneLine(f));
  for (const n of r.notes) console.log(oneLine(n));
  for (const u of r.unmeasured) console.error(`could not measure: ${oneLine(u)}`);
  if (r.unmeasured.length) return 2;
  if (r.findings.length) return 1;
  console.log('Each question serves an objective, and git keeps no answers file that was named.');
  if (!opt.report.length) { console.log('No report was given, so none was read.'); return 0; }
  console.log(`Looked for in the report: e-mail addresses, telephone numbers, answers of ${COPIED} words or more and quotations of two words or more${r.columns.length ? `, and the values of ${r.columns.join(', ')}` : ''}. None of these is in it.`);
  if (!r.columns.length) console.log('No heading of the answers speaks of a person, so no name was looked for.');
  if (opt['no-names-in'].length > r.notes.length) console.log(`You said that nobody is named in: ${oneLine(opt['no-names-in'].join(', '))}.`);
  console.log('A person must still read the report: somebody can be recognised from a name this does not know, a job, a place, or an answer told in other words.');
  return 0;
}

process.exitCode = main(process.argv.slice(2));
