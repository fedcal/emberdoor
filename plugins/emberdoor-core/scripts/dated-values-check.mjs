#!/usr/bin/env node
/**
 * Does every rate, amount, day, period and article in a document have a dated source beside it?
 *
 *   node dated-values-check.mjs <workpaper.json> [--on YYYY-MM-DD]                      reads the document it names
 *   node dated-values-check.mjs <document> --sources <sources.json> [--on YYYY-MM-DD]   a list, or an object with sources[]
 *
 * In the same sentence or table row: [src:<id>] for a published value, whose source has publisher, url, retrieved and
 * expires; [computed:<first 12 signs of the sha256>] for a figure from one of the inputs, which must not have changed. A mark
 * in the heading row of a table holds for its column. One mark stands for every value of its sentence: write one value in a
 * sentence when they come from two places. Exit 0: every value found has one, which a person still has to review. 1: one
 * has none, or its source is missing, incomplete or expired. 2: could not measure, also when a number stands
 * beside the word of a rate, a threshold or a day and is written in no way these patterns know: its line is named. A plain
 * number ("412 vans") is not looked at.
 */
import path from 'node:path';

import { markProblems, marksFor, unknownValues, statements, statutoryValues } from '../lib/bound-text.mjs';
import { projectRoot } from '../lib/emberdoor.mjs';
import { readText, why } from '../lib/read-whole.mjs';
import { brief, isDate, isObject } from '../lib/register-values.mjs';
import { today } from '../lib/registers.mjs';
import { fingerprint, readWorkpaper } from '../lib/workpaper.mjs';

const USAGE = 'usage: dated-values-check.mjs <workpaper.json> | <document> --sources <sources.json>  [--on YYYY-MM-DD]';

function parse(argv) {
  const opt = { file: null, sources: null, on: today() };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--sources' || argv[i] === '--on') { opt[argv[i].slice(2)] = argv[i + 1]; i += 1; } else if (argv[i].startsWith('--') || opt.file) return null;
    else opt.file = argv[i];
  }
  return opt.file && opt.sources !== undefined && isDate(opt.on) ? opt : null;
}

/** What to read and what its marks may name. Throws the reason in words when it cannot be known. */
function load({ file, sources }, root) {
  if (sources) {
    const doc = JSON.parse(readText(path.resolve(sources)).replace(/^\uFEFF/, ''));
    const list = isObject(doc) ? doc.sources : doc;
    if (!Array.isArray(list)) throw new Error(`${sources} holds no list of sources`);
    return { name: file, file: path.resolve(file), sources: list, inputs: [], own: [] };
  }
  if (path.extname(file).toLowerCase() !== '.json') throw new Error(`${file} is not a workpaper: name its sources with --sources`);
  const { doc, problems } = readWorkpaper(path.resolve(file));
  if (problems.length) throw new Error(`${file} is not a valid workpaper (workpaper-verify.mjs says why)`);
  const body = fingerprint(root, doc.body);
  if (!body.file) throw new Error(`${doc.body} ${body.problem}`);
  return { name: doc.body, file: body.file, sources: doc.sources, inputs: doc.inputs, changed: doc.inputs.filter((x) => fingerprint(root, x.path).sha256 !== x.sha256), own: [doc.preparedOn, doc.professionalReview.date] };
}

function main(argv) {
  const opt = parse(argv);
  if (!opt) { console.error(USAGE); return 2; }
  let ctx;
  let text;
  try {
    ctx = load(opt, projectRoot(process.cwd()));
    text = readText(ctx.file);
    if (!text.trim() || text.includes('\0')) throw new Error(`${ctx.name} ${text.trim() ? 'is not text' : 'is empty'}`);
  } catch (e) { console.error(`could not measure: ${brief(e.code ? `a file cannot be read (${why(e)})` : e instanceof SyntaxError ? `${opt.sources} is not JSON` : e.message)}`); return 2; }
  let values = 0;
  let findings = 0;
  const say = (line, message) => { findings += 1; console.log(`${brief(ctx.name)}:${line}  ${brief(message)}`); };
  const other = [];
  for (const s of statements(text)) {
    const found = statutoryValues(s.text).filter((v) => !ctx.own.includes(v.text));
    values += found.length;
    for (const p of markProblems(s.marks, { ...ctx, on: opt.on })) say(s.line, p);
    for (const m of s.marks.filter((x) => x.kind === 'computed' && x.id)) for (const x of ctx.changed ?? []) if (x.sha256.startsWith(m.id)) say(s.line, `the input ${x.path} is not as it was when the figure was calculated`);
    for (const v of found) if (!marksFor(s, v).length) say(s.line, `${v.text}: no source beside it`);
    other.push(...unknownValues(s, found).map((n) => `${s.line}: ${n}`));
  }
  if (other.length) console.error(brief(`could not measure: ${other.length} number${other.length === 1 ? '' : 's'} beside the word of a rate, a threshold or a day, written in a way this check does not know (line ${other.slice(0, 5).join(', line ')}${other.length > 5 ? ', ...' : ''})`));
  if (findings) return 1;
  if (other.length) return 2;
  console.log(values ? `review: ${values} value${values === 1 ? '' : 's'}, each with a mark in its sentence, row or column. One mark stands for every value there: whether the source says that value is for a person to read.`
    : 'review: no rate, amount, day or article was found, nor a number beside the word of one. A plain number, or a value written in words, is not looked at.');
  return 0;
}

process.exitCode = main(process.argv.slice(2));
