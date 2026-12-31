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
import { ADDRESS, readProblem, runForm, text } from '../lib/check-frame.mjs';

const NOTHING = /^(?:n\/?a|none|nothing|unknown|-+)\.?$/i;

function problems({ verdict, summary, failureScenario, evidence }, on) {
  const lines = Array.isArray(evidence) ? evidence : [];
  const different = new Set(lines.map((e) => `${e?.kind} ${String(e?.ref).match(ADDRESS)?.[0] ?? e?.ref}`)).size;
  const said = String(summary ?? '').trim();
  return [
    ...(['confirmed', 'plausible', 'refuted'].includes(verdict) ? [] : ['it gives no verdict']),
    ...(lines.length ? [] : ['it names no evidence: nobody can see what was opened']),
    ...lines.flatMap((e, i) => { const p = e?.kind === 'url' ? readProblem(e.ref, on) : text(e?.ref) ? null : 'points at nothing'; return p ? [`evidence ${i + 1} ${p}`] : []; }),
    ...(verdict === 'confirmed' && lines.length && different < 2 ? ['it is confirmed on one line of evidence: two are needed, or a primary source and a reproduction'] : []),
    ...(verdict === 'refuted' && !/^(?:Disproved|Unsubstantiated):/.test(said) ? ['it is refuted, and the summary does not open with Disproved: or Unsubstantiated:'] : []),
    ...(verdict === 'plausible' && !/\bspike\b/i.test(said) ? ['it is plausible, and the summary does not say that nothing rests on it without a spike'] : []),
    ...(text(failureScenario) && !NOTHING.test(failureScenario.trim()) ? [] : ['it does not say in which circumstance the claim is false']),
  ];
}

runForm({ name: 'check-verdict.mjs', schema: 'finding.v1', problems, clean: 'whether the verdict is right is not measured' });
