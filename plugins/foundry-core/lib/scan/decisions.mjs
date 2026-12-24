/**
 * The files by which a person accepts findings: scan.json, the baseline and the suppressions.
 * Each is validated whole before any rule runs; an invalid one stops the scan (REQ-ECCX-007).
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadCatalogue, PRESETS } from './catalogue.mjs';
import { readBounded } from './safe-fs.mjs';
import { SEVERITIES, LIMITS } from './limits.mjs';
import { safe } from './safe-text.mjs';

const DAY = 86_400_000;
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const text = (v) => typeof v === 'string' && v.trim().length > 0;
const rank = (s) => SEVERITIES.indexOf(s);

export class DecisionError extends Error {}
const must = (ok, file, what) => { if (!ok) throw new DecisionError(`${path.basename(file)}: ${safe(what, 120)}`); };

function load(file, required) {
  const r = readBounded(file, path.dirname(file), LIMITS.stateBytes);
  if (r.status === 'absent') { must(!required, file, 'the file does not exist'); return null; }
  must(r.status === 'ok', file, r.reason);
  try {
    const value = JSON.parse(r.buffer.toString('utf8').replace(/^\uFEFF/, ''));
    must(value && typeof value === 'object' && !Array.isArray(value), file, 'is not a JSON object');
    return value;
  } catch (e) {
    if (e instanceof DecisionError) throw e;
    throw new DecisionError(`${path.basename(file)}: is not valid JSON`);
  }
}

const CONFIG_KEYS = ['preset', 'disable', 'severity', 'failOn', 'exampleRoots', 'suppressionMaxDays', 'baselineMaxAgeDays'];

export function loadConfig(file, required = false) {
  const c = file ? load(file, required) : null;
  if (!c) return {};
  const ids = new Map(loadCatalogue().map((r) => [r.id, r]));
  for (const k of Object.keys(c)) must(CONFIG_KEYS.includes(k), file, `unknown key ${k}`);
  must(c.preset === undefined || PRESETS.includes(c.preset), file, 'unknown preset');
  must(c.failOn === undefined || SEVERITIES.includes(c.failOn), file, 'unknown failOn severity');
  for (const d of c.disable ?? []) {
    must(ids.has(d?.rule), file, `disable names an unknown rule ${d?.rule}`);
    must(text(d.reason) && isDate(d.expires), file, `disable of ${d.rule} needs a reason and an expires date`);
  }
  for (const [id, v] of Object.entries(c.severity ?? {})) {
    const level = typeof v === 'string' ? v : v?.level;
    must(ids.has(id) && SEVERITIES.includes(level), file, `severity of ${id} is not valid`);
    must(rank(level) <= rank(ids.get(id).severity) || text(v?.reason), file, `lowering ${id} needs a reason`);
  }
  must(c.exampleRoots === undefined || (Array.isArray(c.exampleRoots) && c.exampleRoots.every(text)), file, 'exampleRoots is a list of names');
  return c;
}

export function loadBaseline(file, required = false) {
  const b = file ? load(file, required) : null;
  if (!b) return null;
  must(b.version === 1 && Array.isArray(b.entries) && b.entries.every((e) => text(e?.fingerprint)), file, 'is not a version 1 baseline');
  return b;
}

export function loadSuppressions(file, { today, maxDays = 180, required = false }) {
  const s = file ? load(file, required) : null;
  if (!s) return [];
  must(s.version === 1 && Array.isArray(s.entries), file, 'is not a version 1 suppression file');
  const limit = new Date(Date.parse(today) + maxDays * DAY).toISOString().slice(0, 10);
  for (const e of s.entries) {
    must(text(e?.ruleId) && text(e.reason) && text(e.owner) && isDate(e.expires), file, 'each entry needs ruleId, reason, owner and expires');
    must(text(e.fingerprint) || text(e.path), file, `the entry for ${e.ruleId} names neither a fingerprint nor a path`);
    must(e.expires <= limit, file, `the entry for ${e.ruleId} expires more than ${maxDays} days ahead`);
    must(e.ruleId !== 'secret-literal' || (text(e.fingerprint) && !e.path), file, 'a secret is suppressed by fingerprint only');
  }
  return s.entries;
}

const glob = (pattern) => new RegExp(`^${pattern.split(/(\*\*|\*)/).map((p) => (p === '**' ? '.*' : p === '*' ? '[^/]*' : p.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))).join('')}$`);

const covers = (e, f) => e.ruleId === f.ruleId && (e.fingerprint ? e.fingerprint === f.fingerprint : e.path.length <= 200 && glob(e.path).test(f.path));

const RUNNING_LAYERS = new Set(['active', 'project-local', 'plugin-installed']);

/** The suppression or baseline entry that accepts a finding, if any. */
export function accepted(finding, { suppressions, baseline, today }) {
  if (finding.ruleId === 'secret-literal' && RUNNING_LAYERS.has(finding.sourceKind)) return null;
  const entry = suppressions.find((e) => covers(e, finding) && e.expires >= today);
  if (entry) return { status: 'suppressed', suppression: { reason: safe(entry.reason), owner: safe(entry.owner), expires: entry.expires } };
  const known = baseline?.entries.find((e) => e.fingerprint === finding.fingerprint);
  return known ? { status: 'baselined', firstSeen: safe(known.firstSeen ?? baseline.created ?? '') } : null;
}

export function writeBaseline(file, findings, today) {
  const entries = findings.map((f) => ({ fingerprint: f.fingerprint, ruleId: f.ruleId, firstSeen: f.firstSeen ?? today }))
    .sort((a, b) => (a.fingerprint < b.fingerprint ? -1 : 1));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify({ version: 1, created: today, entries }, null, 2)}\n`);
  return entries.length;
}
