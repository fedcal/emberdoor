/**
 * Scale profiles (ROADMAP M16, section 4.9) and the scale-profile model policy (M68, section 4.12).
 *
 * The solo / sme / enterprise matrix lives in `profiles/scales.json`. This module holds no scale
 * name, dimension value or model: it loads the file, checks its shape and resolves what one scale
 * means for one question. Node standard library only; every function except `loadScales` is pure.
 *
 * Rules every resolver keeps:
 *  - An UNSET scale resolves to the file's `default` (reported, never silent).
 *  - An UNKNOWN scale fails closed to the strictest scale (the last entry of `order`): a typo of
 *    "enterprise" must not quietly become "solo".
 *  - A scale never changes a kernel gate's own flag. Only `enforcement: "off"` turns a domain gate
 *    off, and it is reported as `off`, not as `warn` (fact-0009).
 */
import fs from 'node:fs';

import { ADVERSARIAL_CLASS, resolveModel } from './models.mjs';
import { isDay } from './plain-values.mjs';

export const SCALES_FILENAME = 'scales.json';
export const DIMENSION_STATUSES = Object.freeze(['enforced', 'resolved']);
const ID = /^[a-z][a-z0-9-]*$/;

/** True for a file in `profiles/` that is a context profile, i.e. any `*.json` but scales.json. */
export function isContextProfileFile(name) {
  return name.endsWith('.json') && name !== SCALES_FILENAME;
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/** Every structural problem with a parsed scales.json, as messages. Empty means usable. */
export function validateScales(s) {
  const problems = [];
  if (!isObj(s)) return ['scales.json must contain a JSON object'];
  if (s.schema !== 'scales.v1') problems.push('"schema" must be "scales.v1"');
  if (typeof s.source !== 'string' || !s.source) problems.push('"source" is required');
  for (const k of ['checkedOn', 'expires']) if (!isDay(s[k])) problems.push(`"${k}" must be an ISO date (got ${JSON.stringify(s[k])})`);
  const order = Array.isArray(s.order) ? s.order : [];
  if (!order.length || !order.every((id) => typeof id === 'string' && ID.test(id))) problems.push('"order" must list the scale ids, least strict first');
  if (!order.includes(s.default)) problems.push(`"default" must be one of "order" (got ${JSON.stringify(s.default)})`);
  if (!isObj(s.scales)) problems.push('"scales" must be an object');
  if (!isObj(s.dimensions) || !Object.keys(s.dimensions).length) problems.push('"dimensions" must be a non-empty object');
  for (const id of order) {
    const sc = isObj(s.scales) ? s.scales[id] : null;
    if (!isObj(sc)) { problems.push(`scales.${id} is missing`); continue; }
    if (!Array.isArray(sc.plugins) || !sc.plugins.every((p) => typeof p === 'string')) problems.push(`scales.${id}.plugins must be an array of plugin names`);
    if (!isObj(sc.models)) problems.push(`scales.${id}.models must be an object (use {} for no override)`);
  }
  for (const [name, dim] of Object.entries(isObj(s.dimensions) ? s.dimensions : {})) {
    if (!isObj(dim)) { problems.push(`dimensions.${name} must be an object`); continue; }
    if (typeof dim.label !== 'string' || typeof dim.readBy !== 'string') problems.push(`dimensions.${name} needs "label" and "readBy"`);
    if (!DIMENSION_STATUSES.includes(dim.status)) problems.push(`dimensions.${name}.status must be one of ${DIMENSION_STATUSES.join(', ')}`);
    for (const id of order) {
      const v = isObj(dim.values) ? dim.values[id] : null;
      if (!isObj(v) || typeof v.summary !== 'string') problems.push(`dimensions.${name}.values.${id} is missing or has no summary`);
    }
  }
  return problems;
}

/** Read and validate scales.json. Returns { scales } or { error }; never falls back to defaults. */
export function loadScales(file) {
  let raw;
  try { raw = fs.readFileSync(file, 'utf8').replace(/^﻿/, ''); } catch (e) {
    return { error: `scales file is missing or unreadable (${file}): ${e.code || e.message}`, missing: e.code === 'ENOENT' };
  }
  let data;
  try { data = JSON.parse(raw); } catch (e) { return { error: `scales file is not valid JSON (${file}): ${e.message}` }; }
  const problems = validateScales(data);
  if (problems.length) return { error: `scales file ${file} is malformed: ${problems.join('; ')}` };
  return { scales: data };
}

/**
 * The scale in force. `source` is `default` (unset), `config` (a known id) or `fail-closed`
 * (an unknown id, resolved to the strictest scale, with `issue` saying so).
 */
export function resolveScale(scales, requested) {
  if (requested === undefined || requested === null) return { id: scales.default, source: 'default', issue: null };
  if (scales.order.includes(requested)) return { id: requested, source: 'config', issue: null };
  const strictest = scales.order[scales.order.length - 1];
  return {
    id: strictest,
    source: 'fail-closed',
    issue: `scale "${requested}" is not one of ${scales.order.join(', ')}; treated as "${strictest}", the strictest, until it is fixed`,
  };
}

/** One row per dimension for the resolved scale: { name, label, status, readBy, summary, value }. */
export function describeDimensions(scales, requested) {
  const { id } = resolveScale(scales, requested);
  return Object.entries(scales.dimensions).map(([name, dim]) => ({
    name, label: dim.label, status: dim.status, readBy: dim.readBy, summary: dim.values[id].summary, value: dim.values[id],
  }));
}

/**
 * Whether a failing domain check warns or gates under a scale: `gate`, `warn` or `off`.
 * Only `enforcement: "off"` returns `off`; `warn` softens Bash rules and nothing else (fact-0009).
 */
export function checkDisposition(scales, requested, domain, { enforcement } = {}) {
  if (enforcement === 'off') return 'off';
  const { id } = resolveScale(scales, requested);
  const table = scales.dimensions.domainChecks?.values[id]?.disposition || {};
  return table[domain] || table.default || 'gate';
}

/** What a Tier 2 action needs under a scale: { scale, confirm, ledger, distinctApprover }. */
export function tier2Requirements(scales, requested) {
  const { id } = resolveScale(scales, requested);
  const v = scales.dimensions.tier2Actions?.values[id] || {};
  return { scale: id, confirm: v.confirm !== false, ledger: v.ledger || 'mandatory', distinctApprover: v.distinctApprover !== false };
}

const person = (v) => (typeof v === 'string' ? v.trim().toLowerCase() : '');

/**
 * Evaluate a Tier 2 action ({ preparer, approver, confirmed, ledgerRow }) against a scale.
 * Returns { scale, satisfied, missing[] } where missing names each unmet requirement:
 * `confirmation`, `ledger-row`, `distinct-approver`. Its caller is the M17 connector gate
 * (hooks/connector-gate.mjs), which denies a Tier 2 call when `distinct-approver` is missing.
 */
export function evaluateTier2Action(scales, requested, action = {}) {
  const req = tier2Requirements(scales, requested);
  const missing = [];
  if (req.confirm && action.confirmed !== true) missing.push('confirmation');
  if (req.ledger === 'mandatory' && action.ledgerRow !== true) missing.push('ledger-row');
  if (req.distinctApprover) {
    const p = person(action.preparer);
    const a = person(action.approver);
    if (!a || !p || a === p) missing.push('distinct-approver');
  }
  return { scale: req.scale, satisfied: missing.length === 0, missing };
}

/**
 * The model overrides a scale declares, checked against the registry and the work classes.
 * Returns { overrides[], violations[] }. A rejected entry is never listed as an override.
 * Overrides are declarative: nothing here rewrites an agent or a setting.
 */
export function modelOverrides(scales, requested, { registry, classes }) {
  const { id } = resolveScale(scales, requested);
  const block = scales.scales[id]?.models || {};
  const efforts = registry.claudeCode?.frontmatterEffort || [];
  const overrides = [];
  const violations = [];
  const bad = (cls, rule, message) => violations.push({ scale: id, class: cls, rule, message });
  for (const [cls, entry] of Object.entries(block)) {
    if (cls.startsWith('_')) continue;
    if (cls === ADVERSARIAL_CLASS) {
      bad(cls, 'adversarial-override', `scale "${id}" may not override the ${ADVERSARIAL_CLASS} class, whatever the values (ROADMAP 4.12 invariant 1)`);
      continue;
    }
    const row = classes.classes[cls];
    if (!row) { bad(cls, 'class-unknown', `scale "${id}" overrides "${cls}", which is not a work class in agent-classes.json`); continue; }
    if (!isObj(entry)) { bad(cls, 'entry-invalid', `scale "${id}" override for "${cls}" must be an object { model, effort, why }`); continue; }
    if (entry.model === 'inherit') { bad(cls, 'model-inherit', `scale "${id}" override for "${cls}" may not be "inherit": the class could no longer be checked`); continue; }
    if (typeof entry.model !== 'string' || resolveModel(registry, entry.model).kind === 'unknown') {
      bad(cls, 'model-unknown', `scale "${id}" override for "${cls}" names model ${JSON.stringify(entry.model)}, which is not in the registry`);
      continue;
    }
    if (!efforts.includes(entry.effort)) { bad(cls, 'effort-invalid', `scale "${id}" override for "${cls}" names effort ${JSON.stringify(entry.effort)} (accepts ${efforts.join(', ')})`); continue; }
    if (typeof entry.why !== 'string' || !entry.why.trim()) { bad(cls, 'why-missing', `scale "${id}" override for "${cls}" has no "why"`); continue; }
    overrides.push({ scale: id, class: cls, from: `${row.model}/${row.effort}`, to: `${entry.model}/${entry.effort}`, why: entry.why });
  }
  return { overrides, violations };
}
