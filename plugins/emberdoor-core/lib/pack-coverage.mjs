/**
 * Is there a pack for each country a piece of work is about? (ROADMAP M112, REQ-CONS-FIN-009)
 * Node standard library only.
 *
 *   coverage({ kind, jurisdictions, on, loaded })
 *     { code, rows: [{ jurisdiction, state, pack, message, limitation? }] }
 *     state: has-pack | expired | not-covered. `loaded` is what loadPacks() returns.
 *
 * CODES: 0 every country has a pack, 1 the pack of one had to be read again, 2 one has none. 2 wins.
 * The pack of another country never answers, and the pack of a union does not answer for a member: a rule a
 * member adds would be missing with nobody saying so. A pack may leave out a lot: its `scope` says what, and nothing
 * here says that a country is covered.
 */

import path from 'node:path';

import { predicateFacts } from './pack-rules.mjs';
import { isDate } from './register-values.mjs';

export const KINDS = Object.freeze(['jurisdiction', 'tax', 'standard']);
/** An ISO 3166 code, or "EU", with the state after it when there is one: US-CA. */
export const JURISDICTION = /^[A-Za-z]{2}(-[A-Za-z0-9]{1,3})?$/;
/** Our packs name some countries in words, and one by the name people use. */
const MARKET = Object.freeze({ gb: 'uk', ca: 'canada', br: 'brazil', in: 'india', jp: 'japan', au: 'australia', cn: 'china' });

/** The names a pack may use for a country: its code, and the word our packs use for it. */
const namesOf = (code) => [...new Set([code, MARKET[code] ?? code])];

/** The countries a pack says it is about. Only a pack of jurisdictions covers many, one control at a time. */
function factsOf(p) {
  const predicates = [p.appliesWhen, ...(p.subdivisions ?? []).map((s) => s.appliesWhen), ...(p.kind === 'jurisdiction' ? (p.controls ?? []).map((c) => c.appliesWhen) : [])];
  // A pack that names a country only to leave it out is not about it.
  return new Set(predicates.filter(Boolean).flatMap((p) => predicateFacts({ allOf: p.allOf, anyOf: p.anyOf })));
}

/** A pack and the ones it takes rules from. */
function chain(pack, packs, seen = []) {
  const parent = pack.parent && packs.find((p) => p.id === String(pack.parent).split('/').at(-1));
  return !parent || seen.includes(parent) ? [...seen, pack] : chain(parent, packs, [...seen, pack]);
}

function row(jurisdiction, { kind, on, loaded }) {
  const names = namesOf(jurisdiction.toLowerCase());
  const ids = names.flatMap((n) => [n, `${n}-${kind}`]);
  const packs = loaded.packs.filter((p) => p.kind === kind);
  const pack = packs.find((p) => ids.includes(p.id)) ?? packs.find((p) => { const facts = factsOf(p); return names.some((n) => facts.has(`markets.${n}`)); });
  const broken = loaded.problems.find((p) => p.level === 'error' && ids.includes(path.basename(p.file ?? '', '.json')));
  if (!pack) {
    const why = broken ? `the pack ${path.basename(broken.file, '.json')} is there and cannot be used` : 'none of its rules was checked';
    return {
      jurisdiction, state: 'not-covered', pack: null, message: `no ${kind} pack for ${jurisdiction}: ${why}`,
      limitation: `No ${kind} pack covers ${jurisdiction}, so no rule of ${jurisdiction} was checked. Put the open questions to an adviser there.`,
    };
  }
  const by = pack.data?.readAgainBy?.[pack.id];
  const old = chain(pack, packs).find((p) => isDate(p.data?.readAgainBy?.[p.id]) && p.data.readAgainBy[p.id] < on);
  if (old) return { jurisdiction, state: 'expired', pack: pack.key, message: `the pack ${old.key} had to be read again by ${old.data.readAgainBy[old.id]}` };
  return { jurisdiction, state: 'has-pack', pack: pack.key, message: isDate(by) ? `read again by ${by}` : 'it does not say when it must be read again' };
}

export function coverage({ kind, jurisdictions, on, loaded }) {
  const rows = [...new Set(jurisdictions.map((j) => j.trim().toUpperCase()))].map((j) => row(j, { kind, on, loaded }));
  const has = (state) => rows.some((r) => r.state === state);
  return { code: !rows.length || has('not-covered') ? 2 : has('expired') ? 1 : 0, rows };
}
