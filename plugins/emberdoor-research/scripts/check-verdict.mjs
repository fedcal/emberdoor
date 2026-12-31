#!/usr/bin/env node
/**
 * Does a verdict on one claim keep the rules of `evidence-verifier`? It reads the form, never whether the verdict is right.
 *
 *   node check-verdict.mjs <finding.v1 file> [--on YYYY-MM-DD]
 *
 * Exit 0: the form is kept. 1: a source from the web with no address or no day it was read, a confirmed claim with fewer
 * than two different lines of evidence, a refuted one that does not open with Disproved: or Unsubstantiated:, a plausible
 * one that does not ask for a spike, or no circumstance in which the claim is false. 2: could not measure.
 */
import { day, isObject, json, runCheck, text, unread } from '../lib/check-frame.mjs';

const ADDRESS = /https?:\/\/[^\s,;)]+/g;
const NOTHING = /^(?:n\/?a|none|nothing|unknown|-+)\.?$/i;

/** What is wrong with a line from the web, or null. A day inside the address is not the day it was read. */
function webProblem(ref, on) {
  if (!text(ref) || !ref.match(ADDRESS)) return 'has no address';
  const days = [...ref.replace(ADDRESS, ' ').matchAll(/\b\d{4}-\d{2}-\d{2}\b/g)].map(([d]) => day(d)).filter((d) => !Number.isNaN(d));
  if (!days.length) return 'does not say the day it was read';
  return days.some((d) => d <= on) ? null : 'was read on a day that has not come';
}

function problems({ verdict, summary, failureScenario, evidence }, on) {
  const lines = Array.isArray(evidence) ? evidence : [];
  const different = new Set(lines.map((e) => `${e?.kind} ${String(e?.ref).match(ADDRESS)?.[0] ?? e?.ref}`)).size;
  const said = String(summary ?? '').trim();
  return [
    ...(['confirmed', 'plausible', 'refuted'].includes(verdict) ? [] : ['it gives no verdict']),
    ...(lines.length ? [] : ['it names no evidence: nobody can see what was opened']),
    ...lines.flatMap((e, i) => { const p = e?.kind === 'url' ? webProblem(e.ref, on) : text(e?.ref) ? null : 'points at nothing'; return p ? [`evidence ${i + 1} ${p}`] : []; }),
    ...(verdict === 'confirmed' && lines.length && different < 2 ? ['it is confirmed on one line of evidence: two are needed, or a primary source and a reproduction'] : []),
    ...(verdict === 'refuted' && !/^(?:Disproved|Unsubstantiated):/.test(said) ? ['it is refuted, and the summary does not open with Disproved: or Unsubstantiated:'] : []),
    ...(verdict === 'plausible' && !/\bspike\b/i.test(said) ? ['it is plausible, and the summary does not say that nothing rests on it without a spike'] : []),
    ...(text(failureScenario) && !NOTHING.test(failureScenario.trim()) ? [] : ['it does not say in which circumstance the claim is false']),
  ];
}

runCheck(([file, flag, value, ...more]) => {
  const on = day(value ?? new Date().toISOString().slice(0, 10));
  if (!file || file.startsWith('--') || (flag !== undefined && (flag !== '--on' || value === undefined)) || more.length || Number.isNaN(on)) return unread('usage: check-verdict.mjs <finding.v1 file> [--on YYYY-MM-DD]');
  const doc = json(file);
  if (!isObject(doc) || doc.schema !== 'finding.v1') return unread('the file is not a finding.v1');
  const found = problems(doc, on);
  found.forEach((p) => console.log(p));
  console.log(found.length ? `${found.length} to correct` : 'the form is kept; whether the verdict is right is not measured');
  return found.length ? 1 : 0;
});
