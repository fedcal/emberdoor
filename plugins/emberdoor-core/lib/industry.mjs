/**
 * What a project says about its industry, and what a person decided (ROADMAP M132, REQ-CONS-IND-004, -010).
 * Node standard library only. Read by the gates, so it never throws and starts nothing.
 *
 *   readFacts(root)            { facts, provenance, file, problem }. The profile is the one of the compliance
 *                              work, <state>/compliance/profile.json: a flat map, or a map under "facts". Both
 *                              shapes are documented and in use. "provenance": { "<fact>": { decidedBy, decidedOn,
 *                              reason } }
 *   factValue(profile, fact)   true, false or "unknown"
 *   decidedNo(profile, fact)   false, and a named person decided it on a day, for a reason that is written there. A
 *                              "false" without the three is what somebody assumed, and lets nothing pass
 *   personProblem(name)        why this cannot be the name of the person who decided, or null
 *   readDecision(root, pack, id)   { state: 'open' | 'recorded' | 'unreadable', problem, record, file }
 *   chosenPacks(cfg)           the pack ids of "industry": { "packs": [...] }
 *
 * A name in a file is what somebody typed. Nothing here can tell who typed it: an answer that has to hold
 * against an agent goes through `emberdoor decide`, which asks for it in a terminal. The profile and the decision
 * records are files whose writes are always asked (ALWAYS_PROTECTED in lib/write-rules.mjs).
 */
import fs from 'node:fs';
import path from 'node:path';

import { PRODUCT_NAMES } from './names.mjs';
import { OWN_AGENTS } from './own-agents.mjs';
import { readInside } from './safe-write.mjs';
import { stateBases, stateBase } from './state-folders.mjs';

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const NOT_A_PERSON = /^(?:the )?(?:ai|bot|claude(?: (?:code|opus|sonnet|haiku|fable)\b.*)?|chatgpt|gpt|copilot|gemini|codex|cursor|assistant|agent|subagent|automation|automatic|system|script|nobody|none|unknown|n\/?a|tbd|todo|user|the user|me|x+|-+|\?+)$/i;
/** The product under any of its names, alone or before a word: an agent of ours, never a person. */
const OURS = new RegExp(`^(?:the )?(?:${PRODUCT_NAMES.join('|')})(?:[-: ]|$)`, 'i');
const AGENTS = new Set(Object.values(OWN_AGENTS).flat());
const REAL_DAY = /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/;

/** `agents`: names of agents outside this product, when the caller knows them. */
export function personProblem(name, agents = new Set()) {
  if (typeof name !== 'string' || !name.trim()) return 'no name of a person';
  const plain = name.trim().replace(/\s+/g, ' ');
  const slug = plain.toLowerCase().replace(/^@/, '').replace(/[\s_]+/g, '-');
  const last = slug.split(':').at(-1);
  if (NOT_A_PERSON.test(plain) || /^claude[-:]/i.test(plain) || OURS.test(plain) || [slug, last].some((s) => AGENTS.has(s) || agents.has(s))) return `"${plain.slice(0, 60)}" is not the name of a person`;
  return null;
}

/** A calendar day that is not in the future; `today` is YYYY-MM-DD. */
export function dayProblem(day, today) {
  if (typeof day !== 'string' || !REAL_DAY.test(day) || new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) !== day) return 'no day as YYYY-MM-DD';
  return day > today ? `the day ${day} is in the future` : null;
}
/** Two words at least: "x" or "todo" is no reason. */
export const reasonProblem = (text) => (typeof text === 'string' && /\p{L}{2,}.*\s.*\p{L}{2,}/su.test(text) && !/^\s*(?:todo|tbd)\b/i.test(text) ? null : 'no reason');
export const localToday = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

/** A JSON file of the state folder: { value }, null when there is none, or a problem. A link out of the project is not followed. */
export function readJson(root, file) {
  try {
    const text = readInside(root, file);
    if (text === null) return fs.existsSync(file) ? { value: null, problem: 'is not a plain file inside the project' } : { value: null };
    return { value: JSON.parse(text.replace(/^\uFEFF/, '')) };
  } catch (e) { return { value: null, problem: e instanceof SyntaxError ? 'is not JSON' : `cannot be read (${e.code ?? 'refused'})` }; }
}

export const PROFILE = ['compliance', 'profile.json'];
export function readFacts(root) {
  const base = stateBases(root).find((b) => fs.existsSync(path.join(b, ...PROFILE))) ?? stateBase(root);
  const file = path.join(base, ...PROFILE);
  const { value, problem } = readJson(root, file);
  const empty = { facts: {}, provenance: {}, file, found: value !== null };
  if (problem) return { ...empty, problem };
  if (value === null) return empty;
  if (!isObject(value)) return { ...empty, problem: 'is not a JSON object' };
  const facts = isObject(value.facts) ? { ...value, ...value.facts } : value;
  return { ...empty, facts, provenance: isObject(value.provenance) ? value.provenance : {} };
}

export const factValue = (profile, fact) => (typeof profile.facts?.[fact] === 'boolean' ? profile.facts[fact] : 'unknown');
export function decidedNo(profile, fact, today = localToday()) {
  if (profile.problem || factValue(profile, fact) !== false) return false;
  const by = profile.provenance?.[fact];
  return !personProblem(by?.decidedBy) && !dayProblem(by?.decidedOn, today) && !reasonProblem(by?.reason);
}

export const DECISIONS_DIR = ['industry', 'decisions'];
/** One file for each decision; one per hazard where the pack asks for one per hazard: `about` is its id. */
export const decisionName = (pack, id, about = null) => `${pack}.${id}${about ? `.${String(about).toLowerCase().replace(/[^a-z0-9-]+/g, '-')}` : ''}.json`;

/** What is missing in a decision record. `answers`: the ones the pack allows, or null for free text. `closing`: the
 * answer that takes the other questions away, which needs a basis: what the person looked at. */
export function decisionProblem(record, { answers = null, closing = null, today = localToday(), agents } = {}) {
  if (!isObject(record)) return 'is not a JSON object';
  if (typeof record.answer !== 'string' || !record.answer.trim()) return 'has no answer';
  if (answers && !answers.includes(record.answer)) return `has an answer the pack does not know (${answers.join(', ')})`;
  const person = personProblem(record.decidedBy, agents);
  if (person) return `decidedBy: ${person}`;
  const day = dayProblem(record.decidedOn, today);
  if (day) return `decidedOn: ${day}`;
  const looked = Array.isArray(record.basis) && record.basis.some((b) => typeof b === 'string' && b.trim());
  return closing !== null && record.answer === closing && !looked ? `basis: "${closing}" needs what the person looked at` : null;
}

export function readDecision(root, pack, id, { answers = null, closing = null, about = null, today = localToday(), agents } = {}) {
  const name = decisionName(pack, id, about);
  const base = stateBases(root).find((b) => fs.existsSync(path.join(b, ...DECISIONS_DIR, name))) ?? stateBase(root);
  const file = path.join(base, ...DECISIONS_DIR, name);
  const { value, problem } = readJson(root, file);
  if (problem) return { state: 'unreadable', problem, record: null, file };
  if (value === null) return { state: 'open', problem: 'no record', record: null, file };
  const missing = decisionProblem(value, { answers, closing, today, agents });
  return missing ? { state: 'open', problem: missing, record: value, file } : { state: 'recorded', problem: null, record: value, file };
}

/** `the product owner`, whether the pack writes the article or not. */
export const the = (role) => (/^(?:the|a|an|whoever|every) /i.test(role) ? role : `the ${role}`);
export const chosenPacks = (cfg) => (Array.isArray(cfg?.industry?.packs) ? cfg.industry.packs : []);
