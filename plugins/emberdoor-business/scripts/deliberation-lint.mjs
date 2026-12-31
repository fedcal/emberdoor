#!/usr/bin/env node
/**
 * deliberation-lint — did each view stand on its own, did every dissent survive, and did a person decide?
 *
 *   node deliberation-lint.mjs <record.json> [--root <dir>] [--json]
 *
 * The record is one JSON file, normally .emberdoor/deliberations/<name>.json. Its shape is in the skill
 * `deliberate-decision`. Two views written apart do not share a run of 10 words that is in neither the brief nor
 * the evidence. Ten is our choice, not a measurement, so the words are shown with the place, for you to judge.
 *
 * EXIT CODES: 0 nothing found · 1 something found · 2 could not measure: no record, a record that is not in the
 * shape, or a number of views nobody chose. Node >= 22, standard library only.
 */
import path from 'node:path';

import { args, createCheck, projectText, sameName } from '../lib/check.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { loadKernel } from '../lib/kernel.mjs';
import { isDay, isText } from '../lib/plain-values.mjs';
import { cut } from '../lib/printable.mjs';

const LIMIT = 'It does not say that the views are good, or that the decision is right. That two agents ran apart is visible only in the session.';
const RUN = 10;
const GRADES = ['A', 'B', 'C', 'D', 'E', 'UNKNOWN'];
const words = (s) => String(s ?? '').normalize('NFC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
const runs = (text) => { const w = words(text); return new Set(Array.from({ length: Math.max(0, w.length - RUN + 1) }, (_, i) => w.slice(i, i + RUN).join(' '))); };

/** What is missing from the shape. A record that cannot be read as one is not measured, never clean. */
function shape(r) {
  const out = [];
  const need = (ok, what) => { if (!ok) out.push(what); };
  need(isText(r?.brief?.question), 'brief.question');
  need(Array.isArray(r?.brief?.options) && r.brief.options.every(isText), 'brief.options, a list of texts');
  need(typeof r?.brief?.reversible === 'boolean', 'brief.reversible, true or false');
  need(isText(r?.brief?.successMeasure), 'brief.successMeasure');
  need(Array.isArray(r?.views) && r.views.every((v) => isText(v?.agent) && isText(v?.text) && Array.isArray(v?.claims) && Array.isArray(v?.dissent) && v.dissent.every((d) => isText(d?.point))), 'views, each with agent, text, claims and dissent (each with a point)');
  need(isText(r?.synthesis?.text) && Array.isArray(r?.synthesis?.dissents), 'synthesis.text and synthesis.dissents');
  return out;
}

function checkViews(check, r) {
  const brief = [r.brief.question, ...r.brief.options, r.brief.successMeasure, r.brief.context];
  const shared = new Set([...brief, ...r.views.flatMap((v) => v.claims.flatMap((c) => [c?.text, c?.excerpt]))].flatMap((t) => [...runs(t)]));
  const own = r.views.map((v) => runs(v.text));
  r.views.forEach((v, i) => {
    r.views.slice(i + 1).forEach((w, j) => {
      const same = [...own[i]].find((run) => own[i + 1 + j].has(run) && !shared.has(run));
      if (same) check.find('view-quotes-view', `${v.agent} and ${w.agent} share the words "${same}", which are not in the brief: run one of them again without the other's text`);
    });
    if (r.views.slice(0, i).some((w) => sameName(w.agent) === sameName(v.agent))) check.find('same-agent-twice', `${v.agent} gives two views`);
    if (!v.claims.length) check.find('no-evidence', `${v.agent} makes no claim with evidence`);
    v.claims.forEach((c, n) => {
      if (c?.kind === 'synthetic') { if (c.grade) check.find('synthetic-with-grade', `${v.agent}: claim ${n + 1} was made by a model, so it has no grade`); } else if (!(GRADES.includes(c?.grade) && isText(c?.source))) check.find('claim-not-graded', `${v.agent}: claim ${n + 1} has no grade from A to E (or UNKNOWN), or no source`);
    });
  });
}

function checkDissent(check, r) {
  for (const v of r.views) {
    v.dissent.forEach((d, i) => {
      const found = r.synthesis.dissents.find((k) => sameName(k?.agent) === sameName(v.agent) && sameName(k?.point) === sameName(d.point));
      if (!found) check.find('dissent-lost', `dissent ${i + 1} of ${v.agent} is not in the synthesis: copy its point word for word`);
      else if (!isText(found.reason)) check.find('dissent-without-reason', `dissent ${i + 1} of ${v.agent} is in the synthesis without its reason`);
    });
  }
}

function checkDecision(check, r, isPerson) {
  const d = r.decision ?? {};
  if (!isText(d.by) || !isText(d.chosen)) { check.find('nobody-decided', 'write who decided and what they chose. The synthesis is not a decision'); return; }
  if (!isPerson(d.by)) check.find('not-a-person', 'decision.by is not the name of a person');
  if (!r.brief.options.some((o) => sameName(o) === sameName(d.chosen))) check.find('not-an-option', 'what was chosen is not one of the options of the brief');
  for (const key of ['decidedOn', 'expectedResult', 'reviewOn']) if (!isText(d[key])) check.find('no-review', `decision.${key} is empty, so nobody will look at the result`);
  for (const key of ['decidedOn', 'reviewOn']) if (isText(d[key]) && !isDay(d[key])) check.unmeasured(`decision.${key} ${cut(d[key], 40)} is not a day of the calendar, written YYYY-MM-DD`);
}

function checkCritique(check, r, optional) {
  if (optional && r.brief.reversible) return;
  if (!isText(r.critique?.agent) || !isText(r.critique?.text)) check.find('no-critique', 'nobody argued against the views');
  else if (r.views.some((v) => sameName(v.agent) === sameName(r.critique.agent))) check.find('critic-has-a-view', `${r.critique.agent} gave a view and then judged it`);
}

async function main([file, ...argv]) {
  const o = args(argv, { values: ['root'], flags: ['json'] });
  const check = createCheck();
  const done = () => check.finish({ limit: LIMIT, json: o.json });
  if (o.error || !file || file.startsWith('--')) { check.unmeasured(o.error ?? 'name the record first'); return done(); }
  const root = path.resolve(o.root ?? process.cwd());
  const kernel = await loadKernel();
  if (kernel.error) { check.unmeasured(kernel.error); return done(); }
  const read = projectText(root, file);
  if (read.error) { check.unmeasured(read.error); return done(); }
  let record;
  try { record = JSON.parse(read.text); } catch { check.unmeasured(`${file} is not JSON`); return done(); }
  const absent = shape(record);
  if (absent.length) { check.unmeasured(`${file} lacks ${absent.join('; ')}`); return done(); }

  const chosen = kernel.config(root)?.business ?? {};
  const min = chosen.deliberationMinViews;
  if (!(Number.isInteger(min) && min > 0)) check.unmeasured('how many separate views does a decision need? Set business.deliberationMinViews in .emberdoor/config.json');
  else if (record.views.length < min) check.find('too-few-views', `${record.views.length} view(s), and you ask for ${min}`);
  for (const agent of chosen.deliberationRoles?.[record.type] ?? []) if (!record.views.some((v) => sameName(v.agent) === sameName(agent))) check.find('role-missing', `a decision of type ${record.type} needs the view of ${agent}`);
  if (record.brief.options.length < 2) check.find('one-option', 'the brief has one option: add carrying on as today');
  checkCritique(check, record, chosen.critiqueOptionalWhenReversible === true);
  checkViews(check, record);
  checkDissent(check, record);
  const { agents } = kernel.loadDescriptions({ root });
  checkDecision(check, record, (name) => kernel.valueProblems({ type: 'person' }, name, { agents }).length === 0);
  check.fact(`${record.views.length} view(s), ${record.views.reduce((n, v) => n + v.dissent.length, 0)} dissent(s)`);
  return done();
}

if (startedDirectly(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
