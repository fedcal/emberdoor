#!/usr/bin/env node
// Emberdoor: the competitor register as a landscape report. Apache-2.0. Node >= 22, standard library only, no network.
//
//   node read-register.mjs [--register marketing/competitors.json] [--root <project>] [--on YYYY-MM-DD]
//
// The register is the one emberdoor-marketing checks (competitor-lint.mjs); this reader needs no other plugin:
// { "own", "expiryDays", "claims": [...], "scores": [ { "competitor", "dimension", "score", "scoredOn", "evidence": [] } ],
//   "rubric": { "inclusion", "tiers", "covered": <score from which a dimension counts as served>,
//               "history": [ { "at", "weights": { "<dimension>": 1 } } ] } }
//
// A cell with no cited evidence is printed `unsupported` and is left out of every total. Weights changed after the
// first score are stated with their day. No dimension, weight or threshold has a default.
//
// Exit 0 every cell supported and no expired row, 1 an unsupported or missing cell or an expired row, 2 no register
// that can be read; findings win.
import fs from 'node:fs';
import path from 'node:path';
import { startedDirectly } from '../../../lib/entry.mjs';
import { after, expiryDaysOf } from '../../../lib/expiry.mjs';

const list = (v) => (Array.isArray(v) ? v : []);
const isText = (v) => typeof v === 'string' && v.trim() !== '';
const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const cited = (s) => list(s?.evidence).some((v) => typeof v === 'string' && /^https?:\/\/\S+$/i.test(v));
const shown = (v) => String(v ?? '').replace(/[\x00-\x1f\x7f|]/g, ' ').trim().slice(0, 120);

export function landscape(doc, on) {
  const history = list(doc.rubric?.history).filter((h) => isDay(h?.at) && h.weights && typeof h.weights === 'object').sort((a, b) => a.at.localeCompare(b.at));
  const weights = history.at(-1)?.weights ?? {};
  const scores = list(doc.scores).filter((s) => isText(s?.competitor) && isText(s?.dimension));
  const dimensions = Object.keys(weights);
  const products = [...new Set([...(isText(doc.own) ? [doc.own] : []), ...scores.map((s) => s.competitor)])];
  const problems = [];
  const cell = (product, dimension) => {
    const s = scores.filter((x) => x.competitor === product && x.dimension === dimension).at(-1);
    if (!s || !Number.isFinite(s.score)) return { text: 'not scored' };
    return cited(s) ? { text: String(s.score), score: s.score } : { text: 'unsupported' };
  };
  const rows = products.map((product) => {
    const cells = dimensions.map((d) => cell(product, d));
    cells.forEach((c, i) => { if (c.score === undefined) problems.push(`${shown(product)}, ${shown(dimensions[i])}: ${c.text}`); });
    const total = cells.every((c) => c.score !== undefined) ? cells.reduce((sum, c, i) => sum + c.score * weights[dimensions[i]], 0) : null;
    return { product, cells, total };
  });
  if (!dimensions.length) problems.push('no dated weights in "rubric.history": nothing can be compared');
  if (!isText(doc.own)) problems.push('no "own": the analyst\'s product is scored under the same rubric');
  if (!isText(doc.rubric?.inclusion)) problems.push('no "rubric.inclusion": who is compared was not fixed');
  for (const r of list(doc.claims)) {
    const days = Number(expiryDaysOf(doc, r));
    if (isDay(r?.retrievedOn) && days > 0 && after(r.retrievedOn, days) < on) problems.push(`claim about ${shown(r.competitor)} read on ${r.retrievedOn}: expired`);
  }
  const first = scores.map((s) => s.scoredOn).filter(isDay).sort()[0];
  const changes = first ? history.slice(1).filter((h) => h.at >= first) : [];
  const late = first && history.length && history[0].at > first;
  return { dimensions, weights, rows, problems, changes, late, first, history, covered: doc.rubric?.covered };
}

function report(doc, l, on) {
  const out = [`# Competitive landscape, read on ${on}`, ''];
  if (l.late) out.push(`Weights first written on ${l.history[0].at}, after the first score of ${l.first}.`, '');
  for (const h of l.changes) out.push(`Weights changed on ${h.at}, after the first score of ${l.first}: ${shown(JSON.stringify(h.weights))}`, '');
  out.push(`| Product | ${l.dimensions.map(shown).join(' | ')} | Weighted total |`, `|---|${l.dimensions.map(() => '---').join('|')}|---|`);
  for (const r of l.rows) out.push(`| ${shown(r.product)}${r.product === doc.own ? ' (own)' : ''} | ${r.cells.map((c) => c.text).join(' | ')} | ${r.total ?? 'not totalled'} |`);
  out.push('', '## White space', '');
  if (!Number.isFinite(l.covered)) out.push('Not computed: set "rubric.covered", the score from which a dimension counts as served.');
  else {
    const others = l.rows.filter((r) => r.product !== doc.own);
    const free = l.dimensions.filter((d, i) => others.length && others.every((r) => r.cells[i].score !== undefined && r.cells[i].score < l.covered));
    out.push(free.length ? `No compared product reaches ${l.covered} on: ${free.map(shown).join(', ')}.` : `None shown: on every dimension a compared product reaches ${l.covered}, or a cell is not supported.`);
  }
  out.push('', '## Bias controls', '',
    `- inclusion rule written: ${isText(doc.rubric?.inclusion) ? shown(doc.rubric.inclusion) : 'no'}`,
    `- weights dated before the first score: ${l.history.length && !l.late ? 'yes' : 'no'}; changes after it: ${l.changes.length}`,
    `- own product under the same dimensions: ${l.rows.some((r) => r.product === doc.own) ? 'yes' : 'no'}`,
    `- cells without cited evidence are marked and left out of totals`,
    '- not controlled: who chose the competitors and the dimensions, and whether a source says what a score says');
  if (l.problems.length) out.push('', '## To correct', '', ...l.problems.map((p) => `- ${p}`));
  return `${out.join('\n')}\n`;
}

export function main(argv, stdout = (s) => process.stdout.write(s), stderr = (s) => process.stderr.write(s)) {
  const args = { root: '.', register: 'marketing/competitors.json', on: new Date().toISOString().slice(0, 10) };
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i].slice(2);
    if (!argv[i].startsWith('--') || !Object.hasOwn(args, name) || argv[i + 1] === undefined) { stderr(`unknown option, or one with no value: ${shown(argv[i])}\n`); return 2; }
    args[name] = argv[i + 1];
  }
  let doc;
  try {
    doc = JSON.parse(fs.readFileSync(path.resolve(args.root, args.register), 'utf8'));
    if (!doc || typeof doc !== 'object') throw new Error('not an object');
  } catch {
    stderr(`could not measure: ${shown(args.register)} is absent or is not JSON\n`);
    return 2;
  }
  const l = landscape(doc, args.on);
  stdout(report(doc, l, args.on));
  return l.problems.length ? 1 : 0;
}

if (startedDirectly(import.meta.url)) process.exitCode = main(process.argv.slice(2));
