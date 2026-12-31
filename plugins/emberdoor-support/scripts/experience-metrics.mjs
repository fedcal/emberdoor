#!/usr/bin/env node
// Satisfaction figures, only from raw answers, each with n, window and response rate.
//
//   node experience-metrics.mjs --study <study.json> [--root <project>] [--json]
//
// The study names the answers file (columns date, question, score), the window, how many people
// were asked, and each question's scale. Exit 0 every figure printed, 1 a defect in the data or a
// figure typed by hand, 2 a figure was withheld or could not be computed.
import fs from 'node:fs';
import path from 'node:path';
import { parseCsv } from '../lib/csv.mjs';
import { KINDS, round } from '../lib/metrics.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { visibleLine, printJson } from '../lib/printable.mjs';
import { stateBase } from '../lib/state-folders.mjs';

const BOUNDARY = 'Boundary: each figure describes the people who answered in that window. It says nothing about those who did not answer, and no change between two windows is tested here.';
const COLUMNS = ['date', 'question', 'score'];
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isDay = (s) => typeof s === 'string' && DAY.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
const whole = (v) => Number.isInteger(v) && v > 0;

function readJson(file) {
  try { return { value: JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) }; } catch (e) { return { error: e.code === 'ENOENT' ? 'does not exist' : `cannot be read (${e.message})` }; }
}

function questionProblem(q) {
  if (!isObject(q) || !Object.hasOwn(KINDS, q.figure)) return `"figure" must be one of ${Object.keys(KINDS).join(', ')}`;
  if (!Array.isArray(q.scale) || q.scale.length !== 2 || !q.scale.every(Number.isFinite) || q.scale[0] >= q.scale[1]) return '"scale" must be [lowest, highest]';
  const missing = KINDS[q.figure].needs.filter((k) => !Number.isFinite(q[k]));
  if (missing.length) return `say ${missing.join(' and ')}`;
  // A level outside the scale, or at its bottom, makes a figure 100% or 0% whatever people answered.
  const [low, high] = q.scale;
  for (const k of KINDS[q.figure].needs) {
    const onScale = k === 'detractorsTo' ? q[k] >= low && q[k] < high : q[k] > low && q[k] <= high;
    if (!onScale) return `"${k}" must split the scale ${low} to ${high}: as written, every answer or none would count`;
  }
  if (q.figure === 'top-minus-bottom' && q.detractorsTo >= q.promotersFrom) return '"detractorsTo" must be below "promotersFrom"';
  return null;
}

export function run(argv) {
  const out = { code: 0, figures: [], findings: [], unmeasured: [], boundary: BOUNDARY };
  const opts = { root: process.cwd() };
  let json = false;
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--json') json = true;
    else if (['--study', '--root'].includes(argv[i]) && argv[i + 1] !== undefined) opts[argv[i].slice(2)] = argv[(i += 1)];
    else out.unmeasured.push(`unknown argument ${argv[i]}`);
  }
  compute(opts, out);
  // A defect makes every figure suspect, so none is shown beside it.
  if (out.findings.length) out.figures = [];
  out.code = out.unmeasured.length ? 2 : out.findings.length ? 1 : 0; // 2 wins over 1
  print(out, json);
  return out.code;
}

function compute(opts, out) {
  if (!opts.study) { out.unmeasured.push('no --study <study.json> was given'); return; }
  const file = path.resolve(opts.root, opts.study);
  const study = readJson(file);
  if (study.error || !isObject(study.value)) { out.unmeasured.push(`study ${study.error ?? 'is not an object'}`); return; }
  const s = study.value;
  if (s.figures !== undefined || Object.values(s.questions ?? {}).some((q) => q?.value !== undefined || q?.result !== undefined)) {
    out.findings.push('the study carries a figure typed by hand: figures are computed from the answers file only');
    return;
  }
  const min = readJson(path.join(stateBase(opts.root), 'config.json')).value?.support?.experience?.minResponses;
  if (!whole(min)) out.unmeasured.push('how few answers are too few? Set support.experience.minResponses in .emberdoor/config.json');
  if (!isDay(s.window?.from) || !isDay(s.window?.to) || s.window.from > s.window.to) out.unmeasured.push('the study needs "window": { "from", "to" } as YYYY-MM-DD');
  if (!isObject(s.questions) || !Object.keys(s.questions).length) out.unmeasured.push('the study names no question');
  for (const [name, q] of Object.entries(s.questions ?? {})) {
    const why = questionProblem(q);
    if (why) out.unmeasured.push(`question ${name}: ${why}`);
  }
  if (typeof s.responses !== 'string') out.unmeasured.push('the study names no "responses" file');
  if (out.unmeasured.length) return;

  let sheet;
  try { sheet = parseCsv(fs.readFileSync(path.resolve(path.dirname(file), s.responses), 'utf8')); } catch (e) { sheet = { error: `cannot be read (${e.code ?? e.message})` }; }
  if (sheet.error) { out.unmeasured.push(`answers file: ${sheet.error}`); return; }
  if (COLUMNS.some((c) => !sheet.header.includes(c))) { out.unmeasured.push(`the answers file needs the columns ${COLUMNS.join(', ')}`); return; }
  // Names, addresses and ids have no use here, so a column nobody asked for is refused unread.
  const extra = sheet.header.filter((c) => !COLUMNS.includes(c));
  if (extra.length) { out.findings.push(`the answers file has other columns (${extra.length}): keep only ${COLUMNS.join(', ')}, so no personal data is stored with the answers`); return; }

  const scores = Object.fromEntries(Object.keys(s.questions).map((k) => [k, []]));
  sheet.rows.forEach((r, i) => {
    const q = Object.hasOwn(s.questions, r.question) ? s.questions[r.question] : null;
    const x = /^-?\d+([.,]\d+)?$/.test(r.score) ? Number(r.score.replace(',', '.')) : NaN;
    if (!q) out.findings.push(`row ${i + 1}: the study has no question of that name`);
    else if (!isDay(r.date)) out.findings.push(`row ${i + 1}: the date is not YYYY-MM-DD`);
    else if (!(x >= q.scale[0] && x <= q.scale[1])) out.findings.push(`row ${i + 1}: the score is not on the scale ${q.scale.join(' to ')}`);
    else if (r.date >= s.window.from && r.date <= s.window.to) scores[r.question].push(x);
    else out.outside = (out.outside ?? 0) + 1;
  });
  if (out.findings.length) return;

  for (const [name, q] of Object.entries(s.questions)) {
    const xs = scores[name];
    const asked = s.asked?.[name];
    if (xs.length < min) { out.unmeasured.push(`${name}: withheld, ${xs.length} answer(s), the minimum is ${min}`); continue; }
    if (!whole(asked)) { out.unmeasured.push(`${name}: how many people were asked? Set "asked": { "${name}": <number> } in the study`); continue; }
    if (xs.length > asked) { out.findings.push(`${name}: ${xs.length} answers from ${asked} people asked`); continue; }
    const kind = KINDS[q.figure];
    out.figures.push({
      question: name, value: round(kind.value(xs, q)), unit: kind.unit.trim(), definition: kind.says(q),
      n: xs.length, asked, responseRate: round((100 * xs.length) / asked), window: s.window,
    });
  }
}

function print(out, json) {
  if (json) { console.log(printJson(out)); return; }
  for (const f of out.figures) console.log(visibleLine(`${f.question}: ${f.value}${f.unit === '%' ? '%' : f.unit ? ` ${f.unit}` : ''} (${f.definition}), n=${f.n}, ${f.window.from} to ${f.window.to}, response rate ${f.responseRate}% of ${f.asked}`));
  for (const f of out.findings) console.log(`finding: ${visibleLine(f)}`);
  for (const u of out.unmeasured) console.log(`could not measure: ${visibleLine(u)}`);
  if (out.outside) console.log(`${out.outside} row(s) outside the window were left out`);
  console.log(out.boundary);
}

if (startedDirectly(import.meta.url)) process.exitCode = run(process.argv.slice(2));
