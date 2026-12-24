/**
 * What pack.v3.schema.json cannot say about an industry pack. Node standard library only.
 *
 *   industryProblems(doc, id)        one file: it loads by fact, every fact it names has a question,
 *                                    every reference is one dated thing that resolves inside the file
 *   industryBlock(doc)               what the loader keeps of the file
 *   linkIndustry(accepted, reject)   over all packs: a law reference names a control that exists in
 *                                    the law pack it names, and no text restates that control
 */

import { factKnown } from './pack-rules.mjs';

/** Declared by the schema so that a later reader needs no new version. Nothing reads them yet. */
const NOT_READ_YET = Object.freeze(['glossary', 'lenses', 'decisions', 'protectedData', 'actuation', 'checks']);
const COPIED_LENGTH = 60;

const factsOf = (pred) => ['allOf', 'anyOf', 'noneOf'].flatMap((k) => pred?.[k] ?? []);
const repeated = (rows, key) => rows.map((r) => r[key]).filter((v, i, all) => all.indexOf(v) !== i);

export function industryProblems(doc, id, today = new Date().toISOString().slice(0, 10)) {
  const out = [];
  const { pack } = doc;
  if (pack.kind !== 'industry') return [`kind "${pack.kind}" is reserved and not read yet`];
  if (id && pack.id !== id) out.push(`pack id "${pack.id}" does not equal the filename "${id}"`);
  if (pack.appliesWhen.always !== undefined) out.push('an industry never loads unconditionally: appliesWhen names facts, without "always"');
  else if (!factsOf(pack.appliesWhen).length) out.push('pack.appliesWhen names no fact');
  for (const key of NOT_READ_YET) {
    if (doc[key] !== undefined) out.push(`"${key}" is declared by pack.v3 but nothing reads or enforces it yet: remove it`);
  }
  for (const fact of factsOf(pack.appliesWhen).concat(doc.records.flatMap((r) => factsOf(r.appliesWhen)))) {
    if (!factKnown(fact, 'pack.v3')) out.push(`appliesWhen names "${fact}", which is not in the fact vocabulary`);
  }
  const asked = new Set(doc.questions.map((q) => q.fact));
  const named = [pack.appliesWhen, ...doc.records.map((r) => r.appliesWhen)].flatMap(factsOf);
  for (const fact of new Set(named)) if (!asked.has(fact)) out.push(`appliesWhen names "${fact}", which has no questions[] entry`);
  const pending = doc.pendingStandards ?? [];
  for (const [rows, what] of [[doc.references, 'reference'], [doc.records, 'record'], [pending, 'standard']]) {
    for (const twice of new Set(repeated(rows, 'id'))) out.push(`${what} id "${twice}" is used twice`);
  }
  for (const s of pending) {
    if (s.checkedOn > today) out.push(`standard ${s.id}: checkedOn ${s.checkedOn} is in the future`);
    if (s.edition === 'unknown' && !s.searched) out.push(`standard ${s.id}: an unknown edition lists where it was searched`);
  }
  for (const r of doc.references) {
    const targets = ['law', 'standard', 'stack'].filter((k) => r[k] !== undefined);
    if (targets.length !== 1) out.push(`reference ${r.id}: exactly one of law, standard or stack`);
    else if (r.standard && !pending.some((s) => s.id === r.standard)) out.push(`reference ${r.id}: no pendingStandards entry "${r.standard}"`);
    else if (r.stack) out.push(`reference ${r.id}: no stack pack can be resolved yet`);
  }
  const references = new Set(doc.references.map((r) => r.id));
  for (const record of doc.records) {
    if (Object.keys(record.locate).length !== 1) out.push(`record ${record.id}: locate takes one of glob or ask`);
    if (record.repoObservable === 'none' && !record.locate.ask) out.push(`record ${record.id}: what the repository cannot show is asked, not searched`);
    for (const ref of record.references ?? []) if (!references.has(ref)) out.push(`record ${record.id}: no reference "${ref}"`);
  }
  return out;
}

export function industryBlock(doc) {
  const { boundary, scale, questions, references, records, pendingStandards = [] } = doc;
  return { boundary, scale, questions, references, records, pendingStandards };
}

/** Every string of a value, however deeply it sits. */
const strings = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);
const flat = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/** The control a "<pack>#<control>" reference points at: { control } | { missing: true } | { notLoaded: true }. */
export function lawTarget(packs, law) {
  const [packId, controlId] = law.split('#');
  const homes = packs.filter((p) => p.id === packId && !p.industry);
  if (!homes.length) return { notLoaded: true };
  const all = homes.flatMap((p) => [...p.controls, ...p.subdivisions.flatMap((s) => s.controls)]);
  const control = all.find((c) => c.controlId === controlId);
  return control ? { control } : { missing: true };
}

export function linkIndustry(accepted, reject) {
  for (const [key, p] of [...accepted]) {
    if (!p.industry) continue;
    const texts = strings(p.industry).map(flat);
    for (const r of p.industry.references.filter((x) => x.law)) {
      const target = lawTarget([...accepted.values()], r.law);
      if (target.notLoaded) continue;
      const requirement = target.control && flat(String(target.control.requirement ?? ''));
      let why = null;
      if (target.missing) why = `reference ${r.id}: ${r.law} is not a control of that pack`;
      else if (requirement.length >= COPIED_LENGTH && texts.some((t) => t.includes(requirement.slice(0, COPIED_LENGTH)))) why = `reference ${r.id}: the text of ${r.law} is restated; point at it, do not copy it`;
      if (why) { reject(p, why); accepted.delete(key); break; }
    }
  }
}
