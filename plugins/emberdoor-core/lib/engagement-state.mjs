/**
 * Where a piece of work stands (ROADMAP M110, M114), computed from the records that are there. Node standard
 * library only. It writes nothing. What the records do not say is null, printed as "unknown": never zero.
 *
 * The waves of an engagement are found by name, `eng-0007.analysis`: no message carries a field for it, because
 * a field the sender must fill is forgotten.
 *
 *   engagementState(doc, { root, on })   { waves, departments, handoffs, waiting, spend, unmeasured, ... }
 *   closingFindings(doc, state, { root, notices }) what stands between the work and its end; `notices` false: switched off
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { queue } from './decisions.mjs';
import { artifactProblems } from './contract-rules.mjs';
import { loadSchema, paths } from './emberdoor.mjs';
import { agentsHere, departmentOf, undeclared } from './engagement-intake.mjs';
import { entry, readBytes, why } from './read-whole.mjs';
import { DAY_MS, agentSlug, clean, instant, isObject } from './register-values.mjs';
import { projectActs } from './project-acts.mjs';
import { missingNotices } from './reserved-acts.mjs';
import { readEvents } from './usage.mjs';

const TOKENS = ['input', 'output', 'cacheRead', 'cacheCreation'];

function artifacts(bytes, unmeasured, name) {
  try {
    const doc = JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
    const all = Array.isArray(doc) ? doc : [doc];
    if (!all.every(isObject)) unmeasured.push(`${name} holds something that is not an artifact`);
    return all.filter(isObject);
  } catch { unmeasured.push(`${name} cannot be read (not JSON)`); return []; }
}

/** The folders of the blackboard whose name starts with the id and a dot. */
export const wavesOf = (root, id, unmeasured = []) => wavesWhere(root, (name) => name.startsWith(`${id}.`), unmeasured);
/** The wave with this name, or null. */
export const readWave = (root, name, unmeasured = []) => wavesWhere(root, (n) => n === name, unmeasured)[0] ?? null;
/** Every folder of the blackboard: a loose file beside them belongs to no wave. */
export const allWaves = (root, unmeasured = []) => wavesWhere(root, () => true, unmeasured, { folders: true });

function wavesWhere(root, wanted, unmeasured, { folders = false } = {}) {
  const base = paths(root).blackboard;
  let names = [];
  try { names = entry(base) ? fs.readdirSync(base, { withFileTypes: true }) : []; } catch (e) { unmeasured.push(`the blackboard cannot be read (${why(e)})`); }
  return names.filter((d) => wanted(d.name) && (!folders || d.isDirectory())).sort((a, b) => a.name.localeCompare(b.name)).flatMap((d) => {
    if (!d.isDirectory()) { unmeasured.push(`${clean(d.name)} on the blackboard is not a folder, so it was not read`); return []; }
    const dir = path.join(base, d.name);
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort().flatMap((f) => {
      const name = `${d.name}/${f}`;
      try {
        const bytes = readBytes(path.join(dir, f));
        return [{ file: name, at: fs.lstatSync(path.join(dir, f)).mtimeMs, sha256: crypto.createHash('sha256').update(bytes).digest('hex'), docs: artifacts(bytes, unmeasured, clean(name)) }];
      } catch (e) { unmeasured.push(`${clean(name)} cannot be read (${why(e)})`); return []; }
    });
    return [{ wave: d.name, files }];
  });
}

const ANSWER_WAITS = new Set(['awaiting-reply', 'blocked']);

/** Did `to` write anything after the question? Recognised from who produced it: no reply names its question. */
function replied(to, at, files, agents) {
  const its = (d) => agentSlug(String(d.producedBy ?? '')) === agentSlug(to) || [to, `emberdoor-${to}`].includes(departmentOf(d.producedBy ?? '', agents));
  return files.some((f) => f.at > at && f.docs.some(its));
}

/** Every hand-over of the waves. `asks`: it waits for somebody; `answered`: each of them wrote afterwards. */
function handoffs(waves, { now, agents, waiting }) {
  const files = waves.flatMap((w) => w.files);
  return files.flatMap((f) => f.docs.filter((d) => String(d.schema).startsWith('handoff.')).map((d) => {
    const to = [].concat(d.to ?? []).filter((t) => typeof t === 'string');
    const asks = ANSWER_WAITS.has(d.status);
    const heard = (t) => (t.trim().toLowerCase() === 'user' ? !waiting.some((i) => i.subject.split('#')[0].endsWith(`/${f.file}`)) : replied(t, f.at, files, agents));
    return { file: f.file, from: d.producedBy, to, status: d.status, days: Math.max(0, Math.floor((now - f.at) / DAY_MS)), asks, answered: asks && to.length > 0 && to.every(heard) };
  }));
}

const signalsOf = (waves) => waves.flatMap((w) => w.files.flatMap((f) => f.docs.filter((d) => d.schema === 'signal.v1').map((d) => ({ file: f.file, id: d.id, answered: isObject(d.disposition) }))));

/**
 * Tokens of the usage records labelled with a wave of this engagement, in all and by department. No label, no
 * guess from the time: null. A session measured by two sources is counted once, from the exported one.
 */
export function spendOf(root, id, agents = agentsHere()) {
  const usage = readEvents(root).filter((e) => e.kind === 'usage');
  const exported = new Set(usage.filter((e) => e.source === 'otel').map((e) => e.session));
  const mine = usage.filter((e) => String(e.wave ?? '').startsWith(`${id}.`) && (e.source !== 'transcript' || !exported.has(e.session)));
  if (!mine.length) return null;
  const sum = (rows) => rows.reduce((n, e) => n + TOKENS.reduce((m, k) => m + (e[k] ?? 0), 0), 0);
  const by = Map.groupBy(mine, (e) => (e.agent ? departmentOf(e.agent, agents) : null) ?? 'the main session or an unknown agent');
  return { tokens: sum(mine), records: mine.length, basis: 'usage records labelled with a wave of this engagement', departments: [...by].map(([dep, rows]) => ({ id: dep, tokens: sum(rows) })).sort((x, y) => y.tokens - x.tokens) };
}

/** The artifacts that do not satisfy the contract they name. */
export function invalidArtifacts(waves) {
  return waves.flatMap((w) => w.files.flatMap((f) => f.docs.flatMap((d) => {
    let schema;
    try { schema = loadSchema(d.schema); } catch { return [`${f.file} names no contract that is known`]; }
    const wrong = artifactProblems(d.schema, schema, d);
    return wrong.length ? [`${f.file} is not a valid ${d.schema}: ${wrong[0]}`] : [];
  })));
}

export function engagementState(doc, { root, now = new Date(), agents = agentsHere() } = {}) {
  const unmeasured = [];
  const waves = wavesOf(root, doc.id, unmeasured);
  const docs = waves.flatMap((w) => w.files.flatMap((f) => f.docs));
  const count = (id) => docs.filter((d) => departmentOf(d.producedBy ?? '', agents) === id).length;
  const others = [...new Set(docs.map((d) => departmentOf(d.producedBy ?? '', agents)).filter((d) => d && d !== 'emberdoor-core' && !doc.departments.includes(d)))];
  const q = queue(root, undefined, { engagements: false });
  const inWaves = (s) => waves.some((w) => s.includes(`/${w.wave}/`));
  const waiting = q.waiting.filter((i) => inWaves(i.subject));
  const sent = handoffs(waves, { now, agents, waiting });
  let used = null;
  try { used = spendOf(root, doc.id, agents); } catch (e) { unmeasured.push(`the usage records cannot be read (${why(e)})`); }
  return {
    id: doc.id, title: doc.title, status: doc.status, days: Math.max(0, Math.floor((now - instant(doc.opened)) / DAY_MS)),
    departments: doc.departments.map((id) => ({ id, artifacts: count(id) })), notAsked: others,
    waves: waves.map((w) => ({ wave: w.wave, artifacts: w.files.reduce((n, f) => n + f.docs.length, 0), last: w.files.length ? new Date(Math.max(...w.files.map((f) => f.at))).toISOString() : null })),
    handoffs: sent.filter((h) => h.asks && !h.answered), sent, signals: signalsOf(waves),
    waiting: waiting.map((i) => ({ id: i.id, question: i.question })),
    spend: used, budget: doc.budget?.tokens ?? null, unmeasured,
  };
}

/** What is wrong with the finished files: not there, or without the notice of a reserved act. */
function deliverableFindings(doc, root, notices) {
  const near = notices ? doc.boundary ?? [] : [];
  const { acts } = projectActs(root);
  const listed = (doc.deliverables ?? []).filter((d) => d.path);
  const missing = (doc.deliverables ?? []).filter((d) => !d.path).map((d) => `${d.id}: no file is named for it`);
  const each = listed.flatMap((d) => {
    let text;
    try { text = readBytes(path.join(root, d.path)).toString('utf8'); } catch (e) { return [`${d.id}: ${d.path} cannot be read (${why(e)})`]; }
    if (!text.trim()) return [`${d.id}: ${d.path} is empty`];
    return near.filter((act) => missingNotices(text, [act], path.extname(d.path), acts).length).map((act) => `${d.path} does not show the notice of ${act}: emberdoor engagement stamp ${doc.id}`);
  });
  const none = near.length && !doc.deliverables?.length ? ['could not measure the notices: a reserved act is near, and no deliverable is listed'] : [];
  return [...missing, ...each, ...none, ...(notices ? undeclared(doc) : [])];
}

export function closingFindings(doc, state, { root, notices = true }) {
  return [
    ...deliverableFindings(doc, root, notices),
    ...state.handoffs.map((h) => `${h.file} is ${h.status}, for ${h.to.join(', ') || 'nobody'}, for ${h.days} days`),
    ...state.signals.filter((s) => !s.answered).map((s) => `${s.file}: the signal ${s.id} has no disposition`),
    ...state.waiting.map((w) => `${w.id} waits for a person: ${w.question}`),
    ...state.unmeasured.map((u) => `could not measure: ${u}`),
  ];
}
