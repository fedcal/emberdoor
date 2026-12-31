/**
 * The rules of an industry pack, pack.v5 (ROADMAP M132, REQ-CONS-IND-001 to -007). Node standard library only.
 *
 *   INDUSTRY_FACTS            the facts industries add to the vocabulary of PACK-FORMAT.md §4. Only a
 *                             pack.v5 may name them; `emberdoor-industry/packs/INDUSTRY-PACK.md` lists them.
 *   industryProblems(doc,{id})   string[]: what the schema cannot express
 *   lawRows(doc, loaded)      [{ id, law, state }]  state: resolved | unresolved
 *   keyedControls(loaded, facts)   the controls of the jurisdiction packs that ask for one of the facts
 *   lintIndustryPack(doc, loaded)  { problems, notes, counts }
 *
 * A pack points at law and standards and contains neither. The shape has no field for a duty and keeps
 * every text short; what is left to check is that each pointer names one thing and that it can be followed.
 */
import { confineTarget, globToRegExp } from './check-kinds.mjs';

export const INDUSTRY_FACTS = Object.freeze({
  sector: ['life-sciences', 'medical-device', 'robotics', 'automotive', 'aerospace', 'retail', 'consumer-goods', 'media', 'logistics', 'real-estate', 'construction', 'agriculture', 'food'],
  product: ['medical-purpose', 'physical-actuation', 'safety-function', 'embedded-firmware', 'autonomous-mobile', 'aerial', 'learning-component'],
  data: ['real-patient'],
  users: ['near-machine'],
  org: ['gxp-system'],
});

export const isIndustryFact = (fact) => {
  const [ns, name, ...rest] = String(fact).split('.');
  return rest.length === 0 && Boolean(INDUSTRY_FACTS[ns]?.includes(name));
};

const factsOf = (pred) => ['allOf', 'anyOf', 'noneOf'].flatMap((k) => pred?.[k] ?? []);
/** Every fact a pack uses to decide something. */
export const packFacts = (doc) => [...new Set([doc.pack.appliesWhen, ...doc.records.map((r) => r.appliesWhen), ...(doc.decisions ?? []).map((d) => d.appliesWhen)].flatMap(factsOf))];

function duplicates(list, what) {
  const seen = new Set();
  return list.filter((x) => seen.has(x.id) || !seen.add(x.id)).map((x) => `${what} ${x.id}: duplicate id`);
}

function globProblems(globs, where) {
  return (globs ?? []).filter((g) => { try { globToRegExp(g); return !confineTarget(g.replace(/[*?{}]/g, 'x')); } catch { return true; } })
    .map((g) => `${where}: "${g}" is not a relative path or glob inside the project`);
}

function referenceProblems(doc) {
  const standards = new Set((doc.pendingStandards ?? []).map((s) => s.id));
  return doc.references.flatMap((r) => {
    const targets = ['law', 'standard', 'title'].filter((k) => k in r);
    const where = `reference ${r.id}`;
    if (targets.length !== 1) return [`${where}: names ${targets.length} things; exactly one of law, standard, title`];
    if (r.standard && !standards.has(r.standard)) return [`${where}: standard "${r.standard}" is not in pendingStandards`];
    if (r.title && !(r.source && r.checkedOn)) return [`${where}: an official text needs its source and the day it was read`];
    return [];
  });
}

function glossaryProblems(doc) {
  const refs = new Set(doc.references.map((r) => r.id));
  return (doc.glossary ?? []).filter((g) => g.source !== 'own-words' && !refs.has(g.source)).map((g) => `glossary "${g.term}": source "${g.source}" is not "own-words" or the id of a reference`);
}

function recordProblems(doc) {
  const refs = new Set(doc.references.map((r) => r.id));
  const decisions = new Set((doc.decisions ?? []).map((d) => d.id));
  return doc.records.flatMap((r) => {
    const where = `record ${r.id}`;
    const out = (r.references ?? []).filter((x) => !refs.has(x)).map((x) => `${where}: reference "${x}" is not in references`);
    const { globs, ask, decision } = r.locate;
    if (!globs && !ask && !decision) out.push(`${where}: locate says neither where to look nor whom to ask`);
    if (r.repoObservable === 'none' && globs) out.push(`${where}: not observable in a repository, so it has no globs`);
    if (r.repoObservable === 'full' && !globs) out.push(`${where}: observable in a repository, so it needs globs`);
    if (decision && !decisions.has(decision)) out.push(`${where}: decision "${decision}" is not in decisions`);
    return [...out, ...globProblems([...(globs ?? []), ...(r.staleWhen?.newer ?? [])], where)];
  });
}

const answerProblems = (doc) => (doc.decisions ?? []).flatMap((d) => [...(d.refuses ?? []), ...(d.settles ? [d.settles.yes, d.settles.no] : [])]
  .filter((a) => !d.answers?.includes(a)).map((a) => `decision ${d.id}: "${a}" is not one of its answers`));

function routeProblems(doc) {
  const decisions = new Map((doc.decisions ?? []).map((d) => [d.id, d]));
  const records = new Set(doc.records.map((r) => r.id));
  const refs = new Set(doc.references.map((r) => r.id));
  return (doc.routes ?? []).flatMap((r) => {
    const d = decisions.get(r.decision);
    if (!d) return [`route ${r.id}: decision "${r.decision}" is not in decisions`];
    return [
      ...(d.answers?.includes(r.answer) ? [] : [`route ${r.id}: "${r.answer}" is not an answer of ${r.decision}`]),
      ...r.documents.filter((x) => x.record && !records.has(x.record)).map((x) => `route ${r.id}: record "${x.record}" is not in records`),
      ...r.documents.flatMap((x) => (x.references ?? []).filter((y) => !refs.has(y)).map((y) => `route ${r.id}: reference "${y}" is not in references`)),
    ];
  });
}

/** What is wrong with a document that already matches the schema. `known(fact)` is the vocabulary. */
export function industryProblems(doc, { id = null, known }) {
  const out = [];
  if (id && doc.pack.id !== id) out.push(`pack id "${doc.pack.id}" does not equal the filename "${id}"`);
  if (doc.pack.parent === doc.pack.id) out.push('a pack cannot be its own parent');
  if (!['allOf', 'anyOf'].some((k) => doc.pack.appliesWhen[k])) out.push('pack: appliesWhen must name a fact that has to be true; an industry is never assumed');
  const used = packFacts(doc);
  const asked = new Set(doc.questions.map((q) => q.fact));
  for (const f of new Set([...used, ...asked, ...(doc.pack.lawFacts ?? []), ...(doc.detect ?? []).map((d) => d.fact)])) if (!known(f)) out.push(`"${f}" is not in the fact vocabulary`);
  if (!doc.pack.parent) for (const f of used) if (!asked.has(f)) out.push(`fact ${f} decides something and no question asks it`);
  for (const [k, what] of [['references', 'reference'], ['pendingStandards', 'standard'], ['records', 'record'], ['decisions', 'decision'], ['routes', 'route'], ['forbiddenClaims', 'claim']]) out.push(...duplicates(doc[k] ?? [], what));
  for (const s of doc.pendingStandards ?? []) if (s.edition === 'unknown' && !s.searched) out.push(`standard ${s.id}: an unknown edition says where one looked ("searched")`);
  out.push(...referenceProblems(doc), ...recordProblems(doc), ...answerProblems(doc), ...routeProblems(doc), ...glossaryProblems(doc));
  for (const d of doc.detect ?? []) out.push(...globProblems(d.globs, `detect ${d.fact}`));
  return out;
}

const controlsOfPack = (p) => [...p.controls, ...p.subdivisions.flatMap((s) => s.controls)];
/** Jurisdiction controls that need or accept one of the facts; `noneOf` does not count, it excludes. */
export function keyedControls(loaded, facts) {
  return loaded.packs.filter((p) => p.kind === 'jurisdiction').flatMap((p) => controlsOfPack(p)
    .filter((c) => [...(c.appliesWhen?.allOf ?? []), ...(c.appliesWhen?.anyOf ?? [])].some((f) => facts.includes(f)))
    .map((c) => `${p.id}#${c.controlId}`));
}

export function lawRows(doc, loaded) {
  const known = new Set(loaded.packs.filter((p) => p.kind === 'jurisdiction').flatMap((p) => controlsOfPack(p).map((c) => `${p.id}#${c.controlId}`)));
  return doc.references.filter((r) => r.law).map((r) => ({ id: r.id, law: r.law, state: known.has(r.law) ? 'resolved' : 'unresolved' }));
}

/** The links of a valid pack, followed. `problems` fail the lint; `notes` are printed and fail nothing. */
export function lintIndustryPack(doc, loaded, { estimate, agents = null }) {
  const rows = lawRows(doc, loaded);
  const legal = loaded.packs.some((p) => p.kind === 'jurisdiction');
  const facts = doc.pack.lawFacts ?? [];
  const keyed = facts.length ? keyedControls(loaded, facts) : [];
  const linked = new Set(rows.map((r) => r.law));
  const missing = keyed.filter((c) => !linked.has(c));
  const unknownEditions = (doc.pendingStandards ?? []).filter((s) => s.edition === 'unknown');
  const lenses = (doc.lenses ?? []).map((l) => ({ agent: l.agent, tokens: estimate(l.text), known: agents ? agents.has(l.agent) : null }));
  return {
    measured: legal || !rows.length,
    problems: [
      ...(legal ? missing.map((c) => `control ${c} asks for ${facts.join(' or ')} and has no law row`) : []),
      ...lenses.filter((l) => l.known === false).map((l) => `lens for "${l.agent}": no installed plugin has that agent`),
    ],
    notes: [
      ...rows.filter((r) => r.state === 'unresolved').map((r) => `law ${r.law}: unresolved, ${legal ? 'no loaded jurisdiction pack has it' : 'no jurisdiction pack is installed'}`),
      ...unknownEditions.map((s) => `standard ${s.designation}: edition unknown; searched ${s.searched.join('; ')}`),
    ],
    counts: { lawRows: rows.length, resolved: rows.filter((r) => r.state === 'resolved').length, keyedControls: facts.length && legal ? keyed.length : null, keyedLinked: facts.length && legal ? keyed.length - missing.length : null, standards: (doc.pendingStandards ?? []).length, unknownEditions: unknownEditions.length, records: doc.records.length, lenses },
  };
}
