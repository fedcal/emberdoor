#!/usr/bin/env node
// Survey percentages, only from the raw response file, each with its n and base.
//
//   node report-survey.mjs --study <study.json> [--check <report.md>] [--root <project>] [--json]
//
// Exit 0 figures printed, 1 a defect in the answers or a percentage in the report that was not
// computed, 2 nothing could be computed. Synthetic answers never enter a figure.
import fs from 'node:fs';
import path from 'node:path';
import { parseCsv } from '../lib/csv.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { visibleLine, printJson } from '../lib/printable.mjs';
import { stateBase } from '../lib/state-folders.mjs';

const ORIGINS = ['human', 'synthetic'];
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const names = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string' && x !== '');

function read(file, parse) {
  try { return { value: parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) }; } catch (e) { return { error: e.code === 'ENOENT' ? 'does not exist' : `cannot be read (${e.message})` }; }
}

function studyProblems(s) {
  const out = [];
  if (!isObject(s.sampling) || typeof s.sampling.method !== 'string' || typeof s.sampling.probability !== 'boolean') out.push('say how people were chosen: "sampling": { "method": "...", "probability": true or false }');
  const questions = Array.isArray(s.questions) ? s.questions : [];
  if (!questions.length || !questions.every((q) => isObject(q) && typeof q.id === 'string' && q.id !== 'origin' && names(q.options) && q.options.length > 1)) out.push('"questions" needs an "id" and at least two "options" each');
  else if (new Set(questions.map((q) => q.id)).size !== questions.length) out.push('two questions have the same id');
  if (s.by !== undefined && (!names(s.by) || s.by.some((b) => !questions.some((q) => q.id === b)))) out.push('"by" lists question ids');
  if (s.weighting !== undefined) out.push('weighting is not computed by this report: remove "weighting" and say the figures are unweighted');
  if (typeof s.responses !== 'string') out.push('name the "responses" file');
  return out;
}

/** Percentages of one question over one group of rows, or the reason there is none. */
function table(question, rows, group, minBase) {
  const answered = rows.filter((r) => r[question.id] !== '');
  const base = answered.length;
  if (base < minBase) return { question: question.id, group, base, suppressed: true };
  const answers = question.options.map((option) => {
    const n = answered.filter((r) => r[question.id] === option).length;
    return { option, n, percent: Math.round((1000 * n) / base) / 10 };
  });
  return { question: question.id, group, base, suppressed: false, answers };
}

/**
 * Is `written` the share n of base, rounded once to the decimals written? Whole numbers only, so that
 * an exact half may be written either way and nothing is rounded twice.
 */
function rounds(written, { n, base }) {
  const [units, decimals = ''] = written.split('.');
  if (decimals.length > 6) return false;
  const scaled = BigInt(`${units}${decimals}`);
  const gap = 100n * BigInt(n) * 10n ** BigInt(decimals.length) - scaled * BigInt(base);
  return (gap < 0n ? -gap : gap) * 2n <= BigInt(base);
}

/** Percentages written in a text that no computed figure gives at the precision written. */
export function uncomputed(text, counts) {
  const out = [];
  text.split(/\r?\n/).forEach((line, i) => {
    for (const m of line.matchAll(/(\d+(?:[.,]\d+)?)\s?(?:%|per ?cent\b|per cento\b)/gi)) {
      const written = m[1].replace(',', '.');
      if (!counts.some((c) => rounds(written, c))) out.push({ line: i + 1, written: m[0] });
    }
  });
  return out;
}

export function report(opts) {
  const out = { code: 2, rows: 0, synthetic: 0, sampling: null, tables: [], findings: [], unmeasured: [], notes: [] };
  const stop = (message) => { out.unmeasured.push(message); return out; };
  if (!opts.study) return stop('no --study <study.json> was given');
  const file = path.resolve(opts.root, opts.study);
  const study = read(file, JSON.parse);
  if (study.error || !isObject(study.value)) return stop(`study ${study.error ?? 'is not an object'}`);
  const s = study.value;
  const problems = studyProblems(s);
  if (problems.length) { out.unmeasured.push(...problems); return out; }
  const config = read(path.join(stateBase(opts.root), 'config.json'), JSON.parse).value;
  const minBase = config?.research?.survey?.minBase;
  if (!Number.isInteger(minBase) || minBase < 1) return stop('how small a base is too small? Set research.survey.minBase in .emberdoor/config.json');

  const sheet = read(path.resolve(path.dirname(file), s.responses), parseCsv);
  const csv = sheet.value;
  if (sheet.error || csv.error) return stop(`response file: ${sheet.error ?? csv.error}`);
  if (!csv.header.includes('origin')) return stop('the response file has no "origin" column, so human and synthetic answers cannot be told apart: it is refused');
  const wanted = ['origin', ...s.questions.map((q) => q.id)];
  const absent = wanted.filter((c) => !csv.header.includes(c));
  if (absent.length) return stop(`the response file has no column for ${absent.join(', ')}`);
  const extra = csv.header.filter((c) => !wanted.includes(c)).length;
  if (extra) out.findings.push(`the response file has ${extra} column(s) the study does not ask about: remove them, so no personal data travels with the answers`);
  // A cell is never printed back: it may hold something a person typed about themselves.
  csv.rows.forEach((r, i) => {
    if (!ORIGINS.includes(r.origin)) out.findings.push(`row ${i + 1}: origin must be ${ORIGINS.join(' or ')}`);
    for (const q of s.questions) if (r[q.id] !== '' && !q.options.includes(r[q.id])) out.findings.push(`row ${i + 1}: ${q.id} is not one of its options`);
  });
  if (out.findings.length) { out.code = 1; return out; }

  const human = csv.rows.filter((r) => r.origin === 'human');
  out.rows = human.length;
  out.synthetic = csv.rows.length - human.length;
  out.sampling = s.sampling;
  if (!human.length) return stop('there is no human answer to count');
  const groups = [['all', human]];
  for (const by of s.by ?? []) for (const option of s.questions.find((q) => q.id === by).options) groups.push([`${by} = ${option}`, human.filter((r) => r[by] === option)]);
  out.tables = s.questions.flatMap((q) => groups.filter(([g]) => !g.startsWith(`${q.id} = `)).map(([g, rows]) => table(q, rows, g, minBase)));
  out.notes = [
    `${out.synthetic} synthetic rows excluded`,
    `Sampling: ${s.sampling.method}.`,
    s.sampling.probability ? 'Declared a probability sample. No margin of error is computed here.' : 'Not a probability sample: these figures describe the people who answered, not the population.',
    'Unweighted.',
  ];
  if (out.tables.every((t) => t.suppressed)) return stop(`every base is under ${minBase}: no percentage can be printed`);

  out.code = 0;
  if (opts.check !== undefined) {
    const text = read(path.resolve(opts.root, opts.check), String);
    if (text.error) return { ...stop(`report to check ${text.error}`), code: 2 };
    const counts = out.tables.flatMap((t) => (t.answers ?? []).map((a) => ({ n: a.n, base: t.base })));
    for (const u of uncomputed(text.value, counts)) out.findings.push(`${opts.check}:${u.line} says ${u.written}, which no computed figure gives`);
    if (out.findings.length) out.code = 1;
  }
  const withheld = out.tables.filter((t) => t.suppressed).length;
  if (withheld) {
    out.unmeasured.push(`${withheld} table(s) withheld: the base is under ${minBase}`);
    if (!out.findings.length) out.code = 2;
  }
  return out;
}

function print(out) {
  for (const t of out.tables) {
    if (t.suppressed) console.log(visibleLine(`${t.question} [${t.group}]: suppressed, base ${t.base} is under the minimum`));
    else for (const a of t.answers) console.log(visibleLine(`${t.question} [${t.group}] ${a.option}: ${a.percent}% (n=${a.n}, base=${t.base})`));
  }
  for (const n of out.notes) console.log(visibleLine(n));
  for (const f of out.findings) console.log(`finding: ${visibleLine(f)}`);
  for (const u of out.unmeasured) console.log(`could not measure: ${visibleLine(u)}`);
}

export function run(argv) {
  const opts = { root: process.cwd() };
  let json = false;
  const unknown = [];
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--json') json = true;
    else if (['--study', '--check', '--root'].includes(argv[i]) && argv[i + 1] !== undefined) opts[argv[i].slice(2)] = argv[(i += 1)];
    else unknown.push(argv[i]);
  }
  const out = unknown.length ? { code: 2, tables: [], notes: [], findings: [], unmeasured: unknown.map((a) => `unknown argument ${a}`) } : report(opts);
  if (json) console.log(printJson(out)); else print(out);
  return out.code;
}

if (startedDirectly(import.meta.url)) process.exitCode = run(process.argv.slice(2));
