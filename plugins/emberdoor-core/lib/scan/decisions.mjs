/**
 * The files by which a person accepts findings: scan.json, the baseline and the suppressions.
 * Trusted: the ones under the user's home, and the ones named on the command line. A file of the
 * project being scanned is applied only when named: a repository does not decide what is accepted
 * about itself. Each is validated whole before any rule runs; an invalid one stops the scan.
 */
import fs from 'node:fs';
import path from 'node:path';
import { loadCatalogue, PRESETS } from './catalogue.mjs';
import { readBounded, decode } from './safe-fs.mjs';
import { SEVERITIES, LIMITS } from './limits.mjs';
import { safe } from './safe-text.mjs';
import { isDay } from '../plain-values.mjs';
import { STATE_DIRS } from '../names.mjs';

const DAY = 86_400_000;
export const MAX_DAYS = 180;
export const CREDENTIAL_MAX_DAYS = 90;
export const FORMAT = 2;
const text = (v) => typeof v === 'string' && v.trim().length > 0;
/** What to add to a message when `expires` is there and is not a day. */
const notADay = (v) => (v === undefined || isDay(v) ? '' : `; expires ${safe(JSON.stringify(v), 30)} is not a day of the calendar`);
const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const rank = (s) => SEVERITIES.indexOf(s);
const after = (today, days) => new Date(Date.parse(today) + days * DAY).toISOString().slice(0, 10);

/** `folder`: the state folder the file is in, or `.` for a file elsewhere, whose place is not repeated. */
export class DecisionError extends Error {
  constructor(message, file = '') {
    super(message);
    const folder = path.basename(path.dirname(file));
    this.folder = STATE_DIRS.includes(folder) ? folder : '.';
  }
}
const must = (ok, file, what) => { if (!ok) throw new DecisionError(`${path.basename(file)}: ${safe(what, 160)}`, file); };

function load(file, required) {
  const r = readBounded(file, path.dirname(file), LIMITS.stateBytes);
  if (r.status === 'absent') { must(!required, file, 'the file does not exist'); return null; }
  must(r.status === 'ok', file, r.reason);
  let value;
  try { value = JSON.parse(decode(r.buffer)); } catch { throw new DecisionError(`${path.basename(file)}: is not valid JSON`, file); }
  must(object(value), file, 'is not a JSON object');
  return value;
}

const CONFIG_KEYS = ['preset', 'disable', 'severity', 'failOn', 'exampleRoots', 'suppressionMaxDays', 'baselineMaxAgeDays'];
const days = (v) => Number.isInteger(v) && v >= 1 && v <= MAX_DAYS;

export function loadConfig(file, { today, required = false }) {
  const c = file ? load(file, required) : null;
  if (!c) return {};
  const ids = new Map(loadCatalogue().map((r) => [r.id, r]));
  const limit = after(today, MAX_DAYS);
  for (const k of Object.keys(c)) must(CONFIG_KEYS.includes(k), file, `unknown key ${k}`);
  must(c.preset === undefined || PRESETS.includes(c.preset), file, 'unknown preset');
  must(c.failOn === undefined || SEVERITIES.includes(c.failOn), file, 'unknown failOn severity');
  must(c.disable === undefined || (Array.isArray(c.disable) && c.disable.every(object)), file, 'disable is a list of entries');
  for (const d of c.disable ?? []) {
    must(ids.has(d.rule), file, `disable names an unknown rule ${d.rule}`);
    must(d.rule !== 'secret-literal', file, 'secret-literal cannot be disabled; accept one value in a suppression');
    must(text(d.reason) && isDay(d.expires), file, `disable of ${d.rule} needs a reason and an expires date${notADay(d.expires)}`);
    must(d.expires <= limit, file, `disable of ${d.rule} expires more than ${MAX_DAYS} days ahead`);
  }
  must(c.severity === undefined || object(c.severity), file, 'severity is an object of rule ids');
  for (const [id, v] of Object.entries(c.severity ?? {})) {
    must(id !== 'secret-literal', file, 'the severity of secret-literal cannot be changed');
    const level = typeof v === 'string' ? v : v?.level;
    must(ids.has(id) && SEVERITIES.includes(level), file, `severity of ${id} is not valid`);
    if (rank(level) <= rank(ids.get(id).severity)) continue;
    must(text(v?.reason) && isDay(v?.expires), file, `lowering ${id} needs a reason and an expires date${notADay(v?.expires)}`);
    must(v.expires <= limit, file, `the lowering of ${id} expires more than ${MAX_DAYS} days ahead`);
  }
  must(c.exampleRoots === undefined || (Array.isArray(c.exampleRoots) && c.exampleRoots.every(text)), file, 'exampleRoots is a list of names');
  must(c.suppressionMaxDays === undefined || days(c.suppressionMaxDays), file, `suppressionMaxDays is 1 to ${MAX_DAYS}`);
  must(c.baselineMaxAgeDays === undefined || (Number.isInteger(c.baselineMaxAgeDays) && c.baselineMaxAgeDays >= 1), file, 'baselineMaxAgeDays is a whole number of days');
  return c;
}

const version = (v, file) => {
  must(v.version !== 1, file, 'version 1 was written before acceptances were bound to content; review the findings and write it again');
  must(v.version === FORMAT && Array.isArray(v.entries), file, `is not a version ${FORMAT} file`);
};

export function loadBaseline(file, required = false) {
  const b = file ? load(file, required) : null;
  if (!b) return null;
  version(b, file);
  must(b.entries.every((e) => text(e?.fingerprint)), file, 'each entry needs a fingerprint');
  return b;
}

export function loadSuppressions(file, { today, maxDays = MAX_DAYS, required = false }) {
  const s = file ? load(file, required) : null;
  if (!s) return [];
  version(s, file);
  const limit = after(today, maxDays);
  for (const e of s.entries) {
    must(text(e?.ruleId) && text(e.reason) && text(e.owner) && isDay(e.expires), file, `each entry needs ruleId, reason, owner and expires${notADay(e?.expires)}`);
    if (e.ruleId === 'secret-literal') {
      must(text(e.path) && text(e.detector) && /^[0-9a-f]{64}$/.test(e.digest), file, 'a credential is never accepted by fingerprint: the entry names path, detector and the digest of the value, as the report gives them');
      must(e.expires <= after(today, CREDENTIAL_MAX_DAYS), file, `a credential entry expires at most ${CREDENTIAL_MAX_DAYS} days ahead`);
    } else must(text(e.fingerprint), file, `the entry for ${e.ruleId} has no fingerprint; a path alone would accept any later content`);
    must(e.expires <= limit, file, `the entry for ${e.ruleId} expires more than ${maxDays} days ahead`);
  }
  return s.entries;
}

const covers = (e, f) => e.ruleId === f.ruleId && (f.ruleId === 'secret-literal'
  // The finding carries `acceptance` only for a value in a test or example folder.
  ? Boolean(f.acceptance) && e.path === f.path && e.detector === f.acceptance.detector && e.digest === f.acceptance.digest
  : e.fingerprint === f.fingerprint && (e.path === undefined || e.path === f.path));

/** The suppression or baseline entry that accepts a finding, if any. */
export function accepted(finding, { suppressions, baseline, today }) {
  const entry = suppressions.find((e) => covers(e, finding) && e.expires >= today);
  if (entry) return { status: 'suppressed', suppression: { reason: safe(entry.reason), owner: safe(entry.owner), expires: entry.expires } };
  // Never by the baseline: a list written in one go accepts no credential.
  if (finding.ruleId === 'secret-literal') return null;
  const known = baseline?.entries.find((e) => e.fingerprint === finding.fingerprint);
  return known ? { status: 'baselined', firstSeen: safe(known.firstSeen ?? baseline.created ?? '') } : null;
}

export function writeBaseline(file, findings, today) {
  const entries = findings.map((f) => ({ fingerprint: f.fingerprint, ruleId: f.ruleId, firstSeen: f.firstSeen ?? today }))
    .sort((a, b) => (a.fingerprint < b.fingerprint ? -1 : 1));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify({ version: FORMAT, created: today, entries }, null, 2)}\n`);
  return entries.length;
}
