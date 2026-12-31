/**
 * The industry packs a project chose, with what they ask of a person (ROADMAP M132, M133). Node standard library only.
 *
 *   packsById(ids)             { packs: [{ id, doc }], missing: [id] }: each pack after the one it adds to
 *   settledFacts(root, packs)  the profile with each fact a recorded decision settles; `disagree` names those where
 *                              the profile says something else
 *   decisionsOf(root, packs)   every decision that applies or may apply, with its state
 *   openDecisions({ root, cfg, blocks })   { open, missing, disagree }
 *
 * A pack is read from the installed plugins, enabled or not: switching a plugin off does not answer a question.
 */
import { evaluatePredicate } from './packs.mjs';
import { installedPacks } from './packs-lint.mjs';
import { chosenPacks, factValue, readDecision, readFacts } from './industry.mjs';

let loaded;
export const industryPacks = () => (loaded ??= installedPacks().packs.filter((p) => p.industry));

export function packsById(ids, all = industryPacks()) {
  const out = [];
  const missing = [];
  const add = (id) => {
    if (out.some((p) => p.id === id)) return;
    const found = all.find((p) => p.id === id);
    if (!found) { missing.push(id); return; }
    if (found.parent) add(found.parent);
    out.push({ id, doc: found.industry });
  };
  ids.forEach(add);
  return { packs: out, missing };
}

export function settledFacts(root, packs) {
  const profile = readFacts(root);
  const disagree = [];
  const facts = { ...profile.facts };
  for (const { id, doc } of packs) for (const d of doc.decisions ?? []) {
    if (!d.settles) continue;
    const r = readDecision(root, id, d.id, { answers: d.answers });
    if (r.state !== 'recorded') continue;
    const said = r.record.answer === d.settles.yes;
    if (![d.settles.yes, d.settles.no].includes(r.record.answer)) continue;
    const now = factValue(profile, d.settles.fact);
    if (now !== 'unknown' && now !== said) disagree.push({ fact: d.settles.fact, profile: now, decision: `${id} ${d.id}` });
    // Where the two disagree the fact is not settled: it stays unknown, and unknown keeps the records in scope.
    facts[d.settles.fact] = now !== 'unknown' && now !== said ? 'unknown' : said;
  }
  return { profile, facts, disagree };
}

export function decisionsOf(root, packs, facts) {
  return packs.flatMap(({ id, doc }) => (doc.decisions ?? []).map((d) => {
    const applies = evaluatePredicate(d.appliesWhen, facts, 'pack.v5').value;
    const r = readDecision(root, id, d.id, { answers: d.answers ?? null });
    const refused = r.state === 'recorded' && Boolean(d.refuses?.includes(r.record.answer));
    return { pack: id, ...d, applies, state: applies === false ? 'not-applicable' : d.each ? 'per-hazard' : r.state, refused, problem: r.problem, record: r.record, file: r.file };
  }));
}

export function openDecisions({ root, cfg, blocks }) {
  const { packs, missing } = packsById(chosenPacks(cfg));
  const { facts, disagree } = settledFacts(root, packs);
  const open = decisionsOf(root, packs, facts).filter((d) => d.blocks === blocks && (d.state === 'open' || d.state === 'unreadable' || d.refused));
  return { open, missing, disagree };
}
