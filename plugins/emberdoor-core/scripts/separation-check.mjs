#!/usr/bin/env node
/**
 * Was work reviewed by somebody other than the one who prepared it, and did a serious finding reach that one?
 *
 *   node separation-check.mjs <wave folder> --escalate-at critical|high|medium|low
 *
 * The folder is one wave of the blackboard. Each review.v1 names in `target` the artifact it reviews, by path. The review
 * and that artifact must not have the same `producedBy`. A finding as serious as --escalate-at, or more, needs a
 * handoff.v2 in the same wave, to the producer of the artifact, that names the review. A plan can use this as the gate of
 * a wave. Exit 0: both hold. 1: a review is named. 2: could not measure: no review, or a target that says no producer.
 */
import fs from 'node:fs';
import path from 'node:path';

import { readText, why } from '../lib/read-whole.mjs';
import { brief, isFilled, isObject } from '../lib/register-values.mjs';

const LEVELS = ['critical', 'high', 'medium', 'low', 'info'];
const unread = (s) => { console.error(`could not measure: ${brief(s)}`); return 2; };
const parse = (file) => JSON.parse(readText(file).replace(/^\uFEFF/, ''));
/** An agent is the same with and without the name of its plugin in front. */
const agent = (name) => String(name).trim().toLowerCase().split(':').pop();

function artifacts(folder) {
  return fs.readdirSync(folder, { withFileTypes: true }).filter((e) => e.isFile() && e.name.endsWith('.json')).map((e) => ({ name: e.name, doc: parse(path.join(folder, e.name)) }));
}

/** The artifact a review is about, looked for from the wave folder, then from each folder above it. */
function targetOf(folder, target) {
  if (!isFilled(target) || !target.endsWith('.json')) return null;
  for (let dir = folder; ; dir = path.dirname(dir)) {
    const file = path.resolve(dir, target);
    if (fs.existsSync(file)) return parse(file);
    if (dir === path.dirname(dir)) return null;
  }
}

function judge(folder, review, handoffs, level) {
  const work = targetOf(folder, review.doc.target);
  if (!isObject(work) || !isFilled(work.producedBy) || !isFilled(review.doc.producedBy)) return { unread: `${review.name}: who prepared the work it reviews is not known` };
  const strange = (review.doc.findings ?? []).filter((f) => !LEVELS.includes(f?.severity)).length;
  if (strange) return { unread: `${review.name}: ${strange} finding${strange === 1 ? '' : 's'} with a severity that is not one of ${LEVELS.join(', ')}` };
  const [preparer, reviewer] = [agent(work.producedBy), agent(review.doc.producedBy)];
  const serious = (review.doc.findings ?? []).filter((f) => LEVELS.includes(f?.severity) && LEVELS.indexOf(f.severity) <= level);
  const told = handoffs.some(({ doc }) => (doc.to ?? []).some((to) => agent(to) === preparer) && (doc.artifacts ?? []).some((a) => path.basename(String(a?.path ?? a)) === review.name));
  return {
    out: [
      ...(preparer === reviewer ? [`${review.name}: ${reviewer} reviewed its own work`] : []),
      ...(serious.length && !told ? [`${review.name}: ${serious.length} serious finding${serious.length === 1 ? '' : 's'}, and no handoff.v2 to ${preparer} names this review`] : []),
    ],
  };
}

function main([folder, flag, name, ...rest]) {
  const level = LEVELS.indexOf(name);
  if (!folder || flag !== '--escalate-at' || level < 0 || rest.length) { console.error('usage: separation-check.mjs <wave folder> --escalate-at critical|high|medium|low'); return 2; }
  const base = path.resolve(folder);
  const all = artifacts(base);
  const of = (schema) => all.filter((a) => a.doc?.schema === schema);
  const reviews = [...of('review.v1'), ...of('review.v2')];
  if (!reviews.length) return unread('no review is in this wave');
  const judged = reviews.map((r) => judge(base, r, of('handoff.v2'), level));
  for (const line of judged.flatMap((j) => j.out ?? [])) console.log(brief(line));
  const holes = judged.map((j) => j.unread).filter(Boolean);
  for (const h of holes) unread(h);
  if (judged.some((j) => j.out?.length)) return 1;
  if (holes.length) return 2;
  console.log(`${reviews.length} review${reviews.length === 1 ? '' : 's'}, each by another producer. The names are what the artifacts say, and nobody observed who wrote them.`);
  return 0;
}

try { process.exitCode = main(process.argv.slice(2)); } catch (e) { process.exitCode = unread(e instanceof SyntaxError ? 'an artifact is not JSON' : e.code ? `a file cannot be read (${why(e)})` : e.message); }
