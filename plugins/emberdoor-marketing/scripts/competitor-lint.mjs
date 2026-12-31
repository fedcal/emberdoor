#!/usr/bin/env node
// The register of what we say about competitors: each row dated, sourced, graded and able to expire, and the
// scores given under rules fixed beforehand.
//
//   node competitor-lint.mjs [--register marketing/competitors.json] [--root <project>] [--on YYYY-MM-DD]
//
// { "own": "<our product>", "expiryDays": { "default": 180, "<type>": 90 },
//   "claims": [ { "competitor", "type", "claim", "source": "https://…", "retrievedOn", "grade" } ],
//   "rubric": { "inclusion": "<who is compared, and why>", "history": [ { "at", "weights": { "<dimension>": 1 } } ] },
//   "scores": [ { "competitor", "dimension", "score", "scoredOn", "evidence": ["https://…"] } ] }
//
// Expiry has no default: how long a claim stays good is the owner's to say. The history of the weights is written by
// hand, so this shows a change that was recorded, and cannot see one that was not.
import { check, isDay, isNumber, isObject, isStated, isText } from '../lib/inputs.mjs';

const list = (v) => (Array.isArray(v) ? v : []);
const isAddress = (v) => isText(v) && /^https?:\/\/\S+$/i.test(v);
const after = (day, days) => new Date(Date.parse(day) + days * 86_400_000).toISOString().slice(0, 10);

check(import.meta.url, {
  title: 'competitor register',
  values: ['register'],
  notCovered: 'whether a source says what the row says, and whether it may be published about another company.',
}, ({ args, on, json, found, missing, note }) => {
  const name = args.register ?? 'marketing/competitors.json';
  const doc = json(name);
  if (!doc) return;
  const claims = list(doc.claims);
  const scores = list(doc.scores);
  if (!claims.length && !scores.length) { missing(name, 'holds no claim and no score'); return; }

  claims.forEach((row, i) => {
    const where = `claim ${i + 1} (${isText(row?.competitor) ? row.competitor : 'no competitor'})`;
    if (!isText(row?.competitor) || !isText(row?.claim)) found(where, 'needs "competitor" and "claim"');
    if (!isAddress(row?.source)) found(where, 'no source address');
    if (!isStated(row?.grade)) found(where, 'no evidence grade');
    if (!isDay(row?.retrievedOn) || row.retrievedOn > on) { found(where, 'no retrieval date, or one in the future'); return; }
    const days = doc.expiryDays?.[row.type] ?? doc.expiryDays?.default;
    if (!isNumber(days) || days <= 0) missing(where, 'no expiry: set "expiryDays" for its type or "default"');
    else if (after(row.retrievedOn, days) < on) found(where, `expired on ${after(row.retrievedOn, days)}: read the source again before the claim is used`);
  });

  if (!scores.length) { note('no score in the register: the bias controls of a scoring were not needed'); return; }
  if (!isStated(doc.rubric?.inclusion)) found(name, 'scores with no rule of who is compared ("rubric.inclusion")');
  const history = list(doc.rubric?.history).filter((h) => isDay(h?.at) && isObject(h.weights)).sort((a, b) => a.at.localeCompare(b.at));
  if (!history.length || history.length !== list(doc.rubric?.history).length) { found(name, 'scores with no dated weights ("rubric.history": "at" and "weights")'); return; }
  const weights = history[history.length - 1].weights;
  const days = scores.map((s) => s?.scoredOn).filter(isDay).sort();
  const first = days[0];
  if (first && history[0].at > first) found(name, `the weights were first written on ${history[0].at}, after the first score of ${first}`);
  for (const h of history.slice(1).filter((x) => first && x.at >= first)) note(`the weights changed on ${h.at}, after the first score of ${first}: say so with the result`);
  if (!isText(doc.own)) found(name, 'no "own": our product is scored under the same dimensions');
  const scored = new Set();
  scores.forEach((s, i) => {
    const where = `score ${i + 1} (${s?.competitor ?? '?'}, ${s?.dimension ?? '?'})`;
    if (!isText(s?.competitor) || !(s?.dimension in weights)) { found(where, 'needs "competitor" and a "dimension" of the rubric'); return; }
    if (!isNumber(s.score) || !isDay(s.scoredOn)) found(where, 'needs "score" (a number) and "scoredOn" (a day)');
    if (!list(s.evidence).some(isAddress)) found(where, 'unsupported: no evidence address for this cell');
    scored.add(`${s.competitor}\n${s.dimension}`);
  });
  const competitors = new Set([...scores.map((s) => s?.competitor).filter(isText), ...(isText(doc.own) ? [doc.own] : [])]);
  for (const c of competitors) {
    for (const d of Object.keys(weights).filter((x) => !scored.has(`${c}\n${x}`))) found(`${c}, ${d}`, 'not scored: every product is scored on every dimension');
  }
  note('bias controls read: who is compared, dated weights, evidence in each cell, our product under the same dimensions');
});
