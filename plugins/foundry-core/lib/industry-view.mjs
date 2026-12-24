/**
 * What `foundry packs show industry/<id>` prints: whether the pack applies and why, the questions
 * the unknown facts raise, and the records the industry expects at this scale. It looks for no
 * record and says nothing about whether one exists. Node standard library only.
 */

import { evaluatePredicate } from './packs.mjs';
import { lawTarget } from './industry-rules.mjs';

const APPLIES = new Map([[true, 'applies'], [false, 'does-not-apply'], ['unknown', 'undetermined']]);

export function industryView(loaded, pack, profile, scale) {
  const { industry } = pack;
  const header = evaluatePredicate(pack.appliesWhen, profile, 'pack.v3');
  const applies = APPLIES.get(header.value);
  // Unset is solo, as for the rest of the kernel; a scale nobody knows hides nothing.
  const size = scale ?? 'solo';
  const sized = ['solo', 'sme', 'enterprise'].includes(size);
  const shown = industry.records.filter((r) => !sized || r.scale.includes(size));
  const records = applies === 'does-not-apply' ? [] : shown.map((r) => {
    const own = evaluatePredicate(r.appliesWhen, profile, 'pack.v3');
    return { ...r, applies: header.value === 'unknown' && own.value !== false ? 'undetermined' : APPLIES.get(own.value) };
  }).filter((r) => r.applies !== 'does-not-apply');
  const open = new Set([...header.unknown, ...records.flatMap((r) => evaluatePredicate(r.appliesWhen, profile, 'pack.v3').unknown)]);
  return {
    pack: pack.key,
    applies,
    // The evaluator names what decided a "no" or an "unknown"; for a "yes" they are the true facts.
    decidingFacts: header.value === true ? ['allOf', 'anyOf'].flatMap((k) => pack.appliesWhen[k] ?? []).filter((f) => profile[f] === true) : header.deciding,
    questions: industry.questions.filter((q) => open.has(q.fact)),
    records,
    hiddenByScale: industry.records.length - shown.length,
    references: industry.references.map((r) => {
      if (r.standard) return { ...r, ...industry.pendingStandards.find((s) => s.id === r.standard), id: r.id };
      const target = lawTarget(loaded.packs, r.law);
      return target.control
        ? { ...r, title: target.control.title ?? null, instrument: target.control.instrument }
        : { ...r, unresolved: 'the law pack is not loaded' };
    }),
    scaleNotes: industry.scale.notes,
    boundary: industry.boundary,
  };
}
