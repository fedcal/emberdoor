/**
 * The kernel pack loader (ROADMAP M12, §4.7). Node standard library only. Any enabled plugin can
 * ship packs/ (pack.v1 or pack.v2) without depending on another vertical.
 *
 *   loadPacks({sources})                 read, validate and link every pack. { packs, problems }.
 *                                        A pack with an error-level problem is not loaded.
 *   loadEnabledPacks({root, pluginsDir, enabled})   the same over every enabled plugin's packs/.
 *   findPack(loaded, ref)                by "kind/id", or by "id" when only one kind has it.
 *   resolvePack(loaded, ref)             the parent chain applied: data merged (child wins),
 *                                        ancestors' controls listed as inheritedControls.
 *   controlsOf(resolved)                 own, subdivision and inherited controls, each tagged.
 *   evaluatePredicate(pred, profile)     three-valued: true, false or 'unknown', never unknown→false.
 *   applicability(resolved, control, profile)   'in-scope' | 'not-applicable' | 'undetermined'.
 *   allowedStatuses(control) / boundStatus(control, status)   normative force as a ceiling:
 *                                        guidance never yields non-compliant (its worst is partial).
 *   checkSpecs(control) / runControlChecks(control, {projectDir})   checks[] through the M11 runner,
 *                                        one check-result.v1 each: evidence, never a verdict.
 *
 * Identity is (kind, id): a tax pack "it" and a jurisdiction pack "it" coexist, and `parent`
 * resolves inside the same kind. A pack.v1 file is kind jurisdiction with no parent; its controls
 * are carried unchanged, so its control count is the one on disk. A pack.v3 file of kind stack has no
 * controls: it carries `stack`, which lib/stack-packs/ reads and `stacks` runs. A pack.v5 file (an
 * industry) has none either: it carries `industry`, which lib/industry.mjs and emberdoor-industry read.
 */

import fs from 'node:fs';
import path from 'node:path';

import { LEGAL_FORMATS, packFormat, packProblems, predicateFacts, factKnown, IMPLIED_FACTS, UNVERIFIED } from './pack-rules.mjs';
import { packSources, enabledPluginNames, defaultPluginsDir } from './plugins.mjs';
import { runChecks } from './checks.mjs';

export const COMPLIANCE_STATUSES = Object.freeze(['compliant', 'partial', 'non-compliant', 'not-applicable', 'undetermined']);
export const GUIDANCE_CEILING = 'partial';
export { UNVERIFIED };

/** The formats whose header may name a parent and a condition to load. */
const SCOPED_FORMATS = Object.freeze([...LEGAL_FORMATS, 'pack.v5']);

const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** A new object: plain objects merge key by key, anything else (arrays included) is replaced. */
export function mergeData(base, over) {
  if (!isPlain(base) || !isPlain(over)) return over === undefined ? base : over;
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) out[k] = isPlain(v) && isPlain(base[k]) ? mergeData(base[k], v) : v;
  return out;
}

function readPack(file) {
  try {
    return { doc: JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, '')) };
  } catch (e) {
    return { error: `unparseable JSON: ${e.message}` };
  }
}

function normalizeControl(c, origin, subdivision = null) {
  const mapsTo = Array.isArray(c.mapsTo)
    ? c.mapsTo.map((m) => (m.source && m.sourceDate ? { ...m, verified: true } : { ...m, verified: false, label: UNVERIFIED }))
    : undefined;
  return { ...c, ...(mapsTo ? { mapsTo } : {}), ...(subdivision ? { subdivision } : {}), origin };
}

function normalize(doc, format, { plugin, root, file }) {
  const header = doc.pack;
  const kind = format === 'pack.v1' ? 'jurisdiction' : header.kind;
  const key = `${kind}/${header.id}`;
  const origin = { pack: key, plugin, pluginRoot: root };
  return {
    format, kind, id: header.id, key, plugin, pluginRoot: root, file, header: { ...header },
    parent: SCOPED_FORMATS.includes(format) ? header.parent ?? null : null,
    appliesWhen: SCOPED_FORMATS.includes(format) ? header.appliesWhen ?? null : null,
    ...(format === 'pack.v5' ? { industry: doc } : {}),
    ...(doc.stack ? { stack: doc.stack, boundary: doc.boundary } : {}),
    controls: (doc.controls ?? []).map((c) => normalizeControl(c, origin)),
    subdivisions: (doc.subdivisions ?? []).map((s) => ({
      id: s.id, name: s.name, appliesWhen: s.appliesWhen, controls: s.controls.map((c) => normalizeControl(c, origin, s.id)),
    })),
    data: doc.data ?? null, changes: doc.changes ?? [], rateTableSource: doc.rateTableSource ?? null,
  };
}

const ownIds = (p) => [...p.controls, ...p.subdivisions.flatMap((s) => s.controls)].map((c) => c.controlId);

/** Drop packs whose parent chain is broken or cyclic, until nothing changes. */
function linkParents(accepted, reject) {
  let changed = true;
  while (changed) {
    changed = false;
    for (const [key, p] of accepted) {
      if (!p.parent) continue;
      const seen = new Set([key]);
      let cur = p;
      let why = null;
      while (cur.parent && !why) {
        const next = accepted.get(`${p.kind}/${cur.parent}`);
        if (!next) why = `parent "${cur.parent}" is not a loaded ${p.kind} pack`;
        else if (seen.has(next.key)) why = `parent chain is a cycle through ${next.key}`;
        else { seen.add(next.key); cur = next; }
      }
      if (why) { reject(p, why); accepted.delete(key); changed = true; }
    }
  }
}

/** Read, validate and link every pack in `sources` ([{ plugin, root, packsDir }]). */
export function loadPacks({ sources = [] } = {}) {
  const problems = [];
  const accepted = new Map();
  const owner = new Map();
  const reject = (p, message) => problems.push({ file: p.file, pack: p.key, level: 'error', message: `${message}; pack not loaded` });
  for (const src of sources) {
    let files = [];
    try { files = fs.readdirSync(src.packsDir).filter((f) => f.endsWith('.json')).sort(); } catch { continue; }
    for (const name of files) {
      const file = path.join(src.packsDir, name);
      const read = readPack(file);
      if (read.error) { problems.push({ file, level: 'error', message: `${read.error}; pack not loaded` }); continue; }
      const found = packProblems(read.doc, { file });
      for (const pr of found) problems.push({ file, ...pr, ...(pr.level === 'error' ? { message: `${pr.message}; pack not loaded` } : {}) });
      if (found.some((pr) => pr.level === 'error')) continue;
      const p = normalize(read.doc, packFormat(read.doc), { plugin: src.plugin, root: src.root, file });
      if (accepted.has(p.key)) { reject(p, `${p.key} is already loaded from ${accepted.get(p.key).file}`); continue; }
      const clash = ownIds(p).find((id) => owner.has(id));
      if (clash) { reject(p, `controlId ${clash} is already defined by ${owner.get(clash)}`); continue; }
      for (const id of ownIds(p)) owner.set(id, p.key);
      accepted.set(p.key, p);
    }
  }
  linkParents(accepted, reject);
  return { packs: [...accepted.values()], problems };
}

/** loadPacks over every enabled plugin's packs/ directory. */
export function loadEnabledPacks({ root = process.cwd(), pluginsDir = defaultPluginsDir(), enabled = enabledPluginNames({ root }) } = {}) {
  return loadPacks({ sources: packSources({ pluginsDir, enabled }) });
}

/** By "kind/id", or by bare id when exactly one kind has it. { pack } or { error }. */
export function findPack(loaded, ref) {
  const packs = loaded.packs ?? loaded;
  const hits = String(ref).includes('/') ? packs.filter((p) => p.key === ref) : packs.filter((p) => p.id === ref);
  if (hits.length === 1) return { pack: hits[0] };
  return { error: hits.length ? `"${ref}" is ambiguous: ${hits.map((p) => p.key).join(', ')}` : `no loaded pack "${ref}"` };
}

/** The parent chain applied. Throws only when `ref` does not name a loaded pack. */
export function resolvePack(loaded, ref) {
  const found = findPack(loaded, ref);
  if (found.error) throw new Error(found.error);
  const chain = [found.pack];
  const packs = loaded.packs ?? loaded;
  while (chain[0].parent) chain.unshift(packs.find((p) => p.key === `${chain[0].kind}/${chain[0].parent}`));
  const self = chain[chain.length - 1];
  const ancestors = chain.slice(0, -1);
  return {
    ...self,
    chain: chain.map((p) => p.key),
    data: chain.reduce((acc, p) => (p.data ? mergeData(acc ?? {}, p.data) : acc), null),
    changes: chain.flatMap((p) => p.changes),
    rateTableSource: [...chain].reverse().find((p) => p.rateTableSource)?.rateTableSource ?? null,
    sources: chain.flatMap((p) => p.header.sources ?? []),
    inheritedControls: ancestors.flatMap((p) => [...p.controls, ...p.subdivisions.flatMap((s) => s.controls)])
      .map((c) => ({ ...c, inheritedFrom: c.origin.pack })),
    ancestors: ancestors.map((p) => ({ key: p.key, appliesWhen: p.appliesWhen, subdivisions: p.subdivisions.map((s) => ({ id: s.id, appliesWhen: s.appliesWhen })) })),
  };
}

/** Own, subdivision and (by default) inherited controls of a resolved pack. */
export function controlsOf(resolved, { inherited = true } = {}) {
  return [...resolved.controls, ...resolved.subdivisions.flatMap((s) => s.controls), ...(inherited ? resolved.inheritedControls ?? [] : [])];
}

/** [fact, from] for each fact that a yes named by this control makes true and the profile does not. No other control sees it. */
const impliedFor = (control, profile) => predicateFacts(control.appliesWhen).filter((from) => profile?.[from] === true)
  .flatMap((from) => (IMPLIED_FACTS[from] ?? []).filter((fact) => profile[fact] !== true).map((fact) => [fact, from]));

const value = (profile, fact, format) => {
  if (!factKnown(fact, format)) return 'unknown';
  const v = profile?.[fact];
  return v === true || v === false ? v : 'unknown';
};

/** Three-valued predicate evaluation. { value: true|false|'unknown', unknown[], deciding[] }. */
export function evaluatePredicate(pred, profile = {}, format = 'pack.v2') {
  if (!pred) return { value: true, unknown: [], deciding: [] };
  const parts = [];
  if (pred.always === true) parts.push({ value: true, unknown: [], deciding: [] });
  const one = (facts, want, all) => {
    const vals = facts.map((f) => [f, value(profile, f, format)]);
    const decided = vals.filter(([, v]) => v === (all ? !want : want)).map(([f]) => f);
    const unknown = vals.filter(([, v]) => v === 'unknown').map(([f]) => f);
    if (all) return decided.length ? { value: false, unknown: [], deciding: decided } : { value: unknown.length ? 'unknown' : true, unknown, deciding: [] };
    return decided.length ? { value: true, unknown: [], deciding: decided } : { value: unknown.length ? 'unknown' : false, unknown, deciding: vals.map(([f]) => f) };
  };
  if (pred.allOf) parts.push(one(pred.allOf, true, true));
  if (pred.anyOf) parts.push(one(pred.anyOf, true, false));
  if (pred.noneOf) parts.push(one(pred.noneOf, false, true));
  return andAll(parts);
}

function andAll(parts) {
  const no = parts.filter((p) => p.value === false);
  if (no.length) return { value: false, unknown: [], deciding: no.flatMap((p) => p.deciding) };
  const unknown = parts.flatMap((p) => p.unknown);
  return unknown.length ? { value: 'unknown', unknown, deciding: [] } : { value: true, unknown: [], deciding: [] };
}

/** Pack, ancestor, subdivision and control predicates together. */
export function applicability(resolved, control, profile = {}) {
  const fmt = resolved.format;
  const preds = [resolved.appliesWhen, ...(resolved.ancestors ?? []).map((a) => a.appliesWhen)];
  const subs = [...resolved.subdivisions, ...(resolved.ancestors ?? []).flatMap((a) => a.subdivisions)];
  if (control.subdivision) preds.push(subs.find((s) => s.id === control.subdivision)?.appliesWhen);
  preds.push(control.appliesWhen);
  const implications = impliedFor(control, profile);
  const facts = [...new Set(preds.filter(Boolean).flatMap(predicateFacts))];
  const read = { ...profile, ...Object.fromEntries(implications.map(([fact]) => [fact, true])) };
  const r = andAll(preds.filter(Boolean).map((p) => evaluatePredicate(p, read, fmt)));
  const status = r.value === true ? 'in-scope' : r.value === false ? 'not-applicable' : 'undetermined';
  const unrecognised = facts.filter((f) => !factKnown(f, fmt));
  const implied = implications.filter(([fact]) => facts.includes(fact)).map(([fact, from]) => `${fact} from ${from}`);
  return { status, unknown: [...new Set(r.unknown)], deciding: [...new Set(r.deciding)], ...(implied.length ? { implied } : {}), ...(unrecognised.length ? { unrecognised } : {}) };
}

/** The compliance-check.v1 statuses this control may take. Guidance never yields non-compliant. */
export function allowedStatuses(control) {
  return control?.normative === 'guidance' ? COMPLIANCE_STATUSES.filter((s) => s !== 'non-compliant') : [...COMPLIANCE_STATUSES];
}

/** Clamp a proposed status to the control's normative force. Throws on a status outside the enum. */
export function boundStatus(control, status) {
  if (!COMPLIANCE_STATUSES.includes(status)) throw new TypeError(`status must be one of ${COMPLIANCE_STATUSES.join(', ')}, got ${JSON.stringify(status)}`);
  return allowedStatuses(control).includes(status) ? status : GUIDANCE_CEILING;
}

/** The runner specs for one control's checks[]. checkId is <controlId>-<check id>. */
export function checkSpecs(control) {
  return (control.checks ?? []).map((c) => ({
    plugin: control.origin.plugin, checkId: `${control.controlId}-${c.id}`, kind: c.kind, target: c.target,
    ...(c.args ? { args: c.args } : {}), ...(c.heuristic !== undefined ? { heuristic: c.heuristic } : {}),
    ...['pattern', 'flags', 'path', 'expect', 'equals'].reduce((o, k) => (c[k] !== undefined ? { ...o, [k]: c[k] } : o), {}),
  }));
}

/** Run one control's checks through the M11 runner. Scripts resolve in the shipping plugin. */
export function runControlChecks(control, { projectDir, timeoutMs, now } = {}) {
  return runChecks(checkSpecs(control), {
    pluginDir: control.origin.pluginRoot, cwd: projectDir, producedBy: 'emberdoor-core/lib/packs.mjs',
    ...(timeoutMs ? { timeoutMs } : {}), ...(now ? { now } : {}),
  });
}
