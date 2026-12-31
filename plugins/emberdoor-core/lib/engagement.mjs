/**
 * The record of a piece of work somebody asked for (ROADMAP M110, engagement.v1). Node standard library only.
 *
 * One file per engagement in .emberdoor/engagements/, kept by git: what was asked, who decides, which
 * departments are on it and what state it is in. It is a record of a person's decisions, never a contract
 * with legal effect. What it cost, who worked on it and which reviews exist are not written here: they are
 * computed from other records (lib/engagement-state.mjs).
 *
 *   engagementProblems(doc, { agents })   the rules that tie two fields together; the schema has the others.
 *   readEngagement(root, id)              { doc, problems } ; throws when it cannot be read.
 *   listEngagements(root)                 { items: [doc], unmeasured }
 *   openEngagement(root, fields, { on })  { doc } or { problems } ; the next free id, never one used before.
 *   move(doc, verb, { at, by, ... })      { doc } or { problem } ; pure, the only way a status changes.
 *   keepEngagement(root, doc)             writes a changed record.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { confineTarget } from './check-kinds.mjs';
import { loadSchema, paths, validate } from './emberdoor.mjs';
import { entry, readText, why } from './read-whole.mjs';
import { instant, isDate, isFilled, isObject, valueProblems } from './register-values.mjs';
import { actIds } from './reserved-acts.mjs';
import { safeWrite } from './safe-write.mjs';

const SCHEMAS = fileURLToPath(new URL('../schemas/', import.meta.url));
export const ENGAGEMENT_ID = /^eng-[0-9]{4,}$/;
export const FOLDER = 'engagements';

/** Which status each verb starts from. `person`: only the person the work is for may do it. */
export const VERBS = Object.freeze({
  accept: { from: ['proposed'], to: 'accepted', person: true },
  hold: { from: ['accepted'], to: 'on-hold', reason: true },
  resume: { from: ['on-hold'], to: 'accepted' },
  close: { from: ['accepted', 'on-hold'], to: 'closed', person: true },
  decline: { from: ['proposed'], to: 'declined', person: true, reason: true },
});

const list = (v) => (Array.isArray(v) ? v : []);
/** A group cannot decide in one voice, and nobody can ask it afterwards why. English and Italian. */
const GROUP = /^((the|our|my|il|lo|la|l'|i|gli|le|nostro|nostra) ?)*(team|board|committee|company|department|management|staff|client|customer|gruppo|squadra|azienda|direzione|consiglio|comitato|ufficio|cliente|reparto)$/i;
const personProblem = (v, agents) => (typeof v === 'string' && GROUP.test(v.trim()) ? `"${v}" is a group, not the name of a person` : valueProblems({ type: 'person' }, v, { agents })[0]?.message ?? null);
const repeated = (values) => values.filter((v, i) => values.indexOf(v) !== i);

/** The transitions, read one after the other: each starts where the one before ended, and the last is the status. */
function historyProblems(doc) {
  const out = [];
  let at = 'proposed';
  let last = null;
  list(doc.history).forEach((h, i) => {
    const allowed = Object.values(VERBS).some((v) => v.from.includes(h?.from) && v.to === h?.to);
    if (h?.from !== at || !allowed) out.push(`#/history/${i}: does not follow from the state before it (${at})`);
    if (last !== null && instant(h?.at) < last) out.push(`#/history/${i}/at: is before the change above it`);
    at = h?.to;
    last = instant(h?.at);
  });
  if (at !== doc.status) out.push(`#/status: is "${doc.status}", and the history ends at "${at}": only the engagement command changes it`);
  return out;
}

export function engagementProblems(doc, { agents } = {}) {
  if (!isObject(doc)) return [];
  const out = [];
  for (const key of ['decisionOwner', 'requester']) {
    const name = doc.request?.[key];
    const wrong = name === undefined ? null : personProblem(name, agents);
    if (wrong) out.push(`#/request/${key}: ${wrong}`);
  }
  if (['declined', 'on-hold'].includes(doc.status) && !isFilled(doc.reason)) out.push(`#/reason: says why the engagement is ${doc.status}`);
  if (doc.status === 'closed' && !isDate(doc.closed)) out.push('#/closed: a closed engagement has the day it closed');
  if (doc.status !== 'closed' && doc.closed !== undefined) out.push(`#/closed: the engagement is ${doc.status}`);
  if (isDate(doc.closed) && isDate(doc.opened) && doc.closed < doc.opened) out.push('#/closed: is before the day it was opened');
  if (isDate(doc.reviewOn) && isDate(doc.opened) && doc.reviewOn < doc.opened) out.push('#/reviewOn: is before the day it was opened');
  if (isFilled(doc.outcome) && doc.status !== 'closed') out.push('#/outcome: is known only when the engagement is closed');
  const acts = list(doc.boundary).length ? actIds() : [];
  list(doc.boundary).forEach((id, i) => { if (!acts.includes(id)) out.push(`#/boundary/${i}: is not an act of the register (emberdoor notice list)`); });
  out.push(...repeated(list(doc.departments)).map((d) => `#/departments: ${d} is there twice`));
  out.push(...repeated(list(doc.deliverables).map((d) => d?.id)).map((d) => `#/deliverables: the id ${d} is there twice`));
  const places = [['plan', doc.plan], ...list(doc.deliverables).map((d, i) => [`deliverables/${i}/path`, d?.path])];
  out.push(...places.filter(([, p]) => p !== undefined && !confineTarget(p)).map(([at]) => `#/${at}: must be a path inside the project, relative to its root`));
  out.push(...historyProblems(doc));
  return out;
}

const place = (root, id) => path.join(paths(root).base, FOLDER, `${id}.json`);
const problemsOf = (doc, agents) => [...validate(loadSchema('engagement.v1', SCHEMAS).schema, doc), ...engagementProblems(doc, { agents })];

export function readEngagement(root, id, { agents } = {}) {
  if (!ENGAGEMENT_ID.test(id ?? '')) throw new Error(`${JSON.stringify(id ?? null)} is not the id of an engagement, such as eng-0001`);
  let text;
  try { text = readText(place(root, id)); } catch (e) { throw new Error(e.code === 'ENOENT' ? `there is no engagement ${id}` : `${id} cannot be read (${why(e)})`); }
  let doc;
  try { doc = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { throw new Error(`${id} is not JSON`); }
  if (doc?.id !== id) throw new Error(`the file ${id}.json holds another id`);
  return { doc, problems: problemsOf(doc, agents) };
}

function idsKept(root) {
  const dir = path.join(paths(root).base, FOLDER);
  if (!entry(dir)) return [];
  return fs.readdirSync(dir).filter((f) => ENGAGEMENT_ID.test(f.replace(/\.json$/, '')) && f.endsWith('.json')).map((f) => f.slice(0, -5)).sort((a, b) => Number(a.slice(4)) - Number(b.slice(4)));
}

export function listEngagements(root, { agents } = {}) {
  const items = [];
  const unmeasured = [];
  let ids = [];
  try { ids = idsKept(root); } catch (e) { return { items, unmeasured: [`the engagements cannot be listed (${why(e)})`] }; }
  for (const id of ids) {
    try {
      const { doc, problems } = readEngagement(root, id, { agents });
      if (problems.length) unmeasured.push(`${id} is not a valid engagement: ${problems[0]}`);
      else items.push(doc);
    } catch (e) { unmeasured.push(e.message); }
  }
  return { items, unmeasured };
}

const textOf = (doc) => `${JSON.stringify(doc, null, 2)}\n`;

export function openEngagement(root, fields, { on, agents } = {}) {
  const highest = Math.max(0, ...idsKept(root).map((id) => Number(id.slice(4))));
  // Two sessions can ask for the same number: the file is made only if it is not there, and the next is tried.
  for (let n = highest + 1; n < highest + 50; n += 1) {
    const doc = { schema: 'engagement.v1', producedBy: 'emberdoor', id: `eng-${String(n).padStart(4, '0')}`, status: 'proposed', opened: on, ...fields };
    const problems = problemsOf(doc, agents);
    if (problems.length) return { problems };
    try { safeWrite(root, place(root, doc.id), textOf(doc), { exclusive: true }); return { doc }; } catch (e) { if (e.code !== 'EEXIST') throw e; }
  }
  throw new Error('no free number was found for the engagement');
}

export function move(doc, verb, { at, by, reason, commit } = {}) {
  const rule = Object.hasOwn(VERBS, verb) ? VERBS[verb] : null;
  if (!rule) return { problem: `${verb} is not one of ${Object.keys(VERBS).join(', ')}` };
  if (!rule.from.includes(doc.status)) return { problem: `${doc.id} is ${doc.status}: ${verb} needs one that is ${rule.from.join(' or ')}` };
  if (rule.reason && !isFilled(reason)) return { problem: `say why: ${verb} ${doc.id} --reason "..."` };
  const { reason: before, ...rest } = doc;
  const row = { at, from: doc.status, to: rule.to, ...(by ? { by } : {}), ...(reason ? { reason } : {}), ...(commit ? { commit } : {}) };
  return { doc: { ...rest, status: rule.to, ...(rule.reason ? { reason } : {}), ...(verb === 'close' ? { closed: at.slice(0, 10) } : {}), history: [...list(doc.history), row] } };
}

export function keepEngagement(root, doc, { agents } = {}) {
  const problems = problemsOf(doc, agents);
  if (problems.length) return { problems };
  safeWrite(root, place(root, doc.id), textOf(doc));
  return { doc };
}

/** From when to when the engagement was being worked on, as milliseconds; an open end is null. */
export function workedOn(doc) {
  const out = [];
  for (const h of list(doc.history)) {
    if (h.to === 'accepted') out.push([instant(h.at), null]);
    else if (out.length && out.at(-1)[1] === null) out.at(-1)[1] = instant(h.at);
  }
  return out;
}
