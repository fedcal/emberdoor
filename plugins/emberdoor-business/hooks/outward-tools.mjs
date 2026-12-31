/**
 * Connector tiers (ROADMAP M17, section 4.10): classify an MCP tool name as `local`, `read`,
 * `outward` or `irreversible` from `data/outward-tools.json`, and find the approver attestation a
 * Tier 2 call carries under `scale: enterprise`.
 *
 * This file is VENDORED: emberdoor-business ships a byte-identical copy as
 * `plugins/emberdoor-business/hooks/outward-tools.mjs`, because a plugin may be installed without
 * its siblings and the action ledger must classify exactly as the gate does. A gated call that
 * is not ledgered, or a ledgered one that was never gated, is the drift this rules out;
 * `plugins/emberdoor-core/test/outward-tools.test.mjs` fails when the copies differ.
 *
 * Node standard library only; the only other module it imports is `names.mjs`, vendored beside it. Every function except the
 * two loaders is pure. Nothing here ever reads `tool_input`: a classification is made from the
 * tool NAME alone, so no argument of a connector call can reach a ledger row or a reason text.
 *
 * Fail-closed rules:
 *  - a name with no `mcp__` prefix is not a connector call (`null`, the caller stays silent);
 *  - a missing or malformed table classifies every `mcp__` name as `outward`, Emberdoor's own
 *    server included: an unreadable table must make the gate ask more, never less;
 *  - a name nothing in the table matches is the table's `default`, which is `outward`.
 */
import fs from 'node:fs';
import { readPlain } from './safe-write.mjs';
import { mentionsNameOf, toolAliases } from './names.mjs';

export const CLASSES = Object.freeze(['local', 'read', 'outward', 'irreversible']);
export const GATED = Object.freeze(new Set(['outward', 'irreversible']));
const SEVERITY = { local: 0, read: 0, outward: 1, irreversible: 2 };
const MAX_NAME = 200;
const CHAINS = new Set(['and', 'or', 'then']);

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const words = (list) => (Array.isArray(list) ? list.filter((w) => typeof w === 'string').map((w) => w.toLowerCase()) : null);

/** Every structural problem with a parsed outward-tools.json, as messages. Empty means usable. */
export function validateOutwardTools(t) {
  const problems = [];
  if (!isObj(t)) return ['outward-tools.json must contain a JSON object'];
  if (t.schema !== 'outward-tools.v1') problems.push('"schema" must be "outward-tools.v1"');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t.checkedOn || '')) problems.push('"checkedOn" must be an ISO date');
  if (!GATED.has(t.default)) problems.push('"default" must be "outward" or "irreversible": an unknown connector tool is gated');
  if (!Array.isArray(t.servers)) problems.push('"servers" must be an array');
  for (const [i, s] of (Array.isArray(t.servers) ? t.servers : []).entries()) {
    if (!isObj(s) || typeof s.pattern !== 'string' || !CLASSES.includes(s.class)) {
      problems.push(`servers[${i}] needs a string "pattern" and a "class" in ${CLASSES.join(', ')}`);
      continue;
    }
    try { new RegExp(s.pattern); } catch (e) { problems.push(`servers[${i}].pattern does not compile: ${e.message}`); }
  }
  const ops = isObj(t.operations) ? t.operations : {};
  if (!words(ops.irreversible?.anyWord)) problems.push('operations.irreversible.anyWord must be an array of words');
  if (!words(ops.outward?.anyWord)) problems.push('operations.outward.anyWord must be an array of words');
  if (!words(ops.read?.firstWord)) problems.push('operations.read.firstWord must be an array of words');
  const starts = ops.irreversible?.startsWork;
  if (starts !== undefined && !(isObj(starts) && ['what', 'verb', 'verbBefore'].every((k) => words(starts[k])))) problems.push('operations.irreversible.startsWork needs "what", "verb" and "verbBefore", each an array of words');
  for (const [i, a] of (Array.isArray(t.actions) ? t.actions : []).entries()) {
    if (!isObj(a) || typeof a.operation !== 'string' || !a.operation || !GATED.has(a.class)) {
      problems.push(`actions[${i}] needs an "operation" and a "class" of outward or irreversible`);
      continue;
    }
    try { new RegExp(a.server ?? ''); } catch (e) { problems.push(`actions[${i}].server does not compile: ${e.message}`); }
  }
  return problems;
}

/** Read and validate the table. Returns { table } or { error }; never falls back to a default table. */
export function loadOutwardTools(file) {
  let raw;
  try { raw = fs.readFileSync(file, 'utf8').replace(/^﻿/, ''); } catch (e) {
    return { error: `outward-tools table is missing or unreadable (${file}): ${e.code || e.message}` };
  }
  let data;
  try { data = JSON.parse(raw); } catch (e) { return { error: `outward-tools table is not valid JSON (${file}): ${e.message}` }; }
  const problems = validateOutwardTools(data);
  if (problems.length) return { error: `outward-tools table ${file} is malformed: ${problems.join('; ')}` };
  return { table: data };
}

/** `mcp__<server>__<operation>` split on the LAST `__`, or null for a name that is not a connector tool. */
export function splitToolName(name) {
  if (typeof name !== 'string' || !name.startsWith('mcp__')) return null;
  const rest = name.slice(5, 5 + MAX_NAME);
  const cut = rest.lastIndexOf('__');
  if (cut <= 0) return { server: rest, operation: '' };
  return { server: rest.slice(0, cut), operation: rest.slice(cut + 2) };
}

/** Lower-case words of an operation name: `sendInvoice-now` and `send_invoice.now` both give [send, invoice, now]. */
export function operationWords(operation) {
  return String(operation)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase());
}

/**
 * The one validity rule for `.emberdoor/config.json` `connectors`, shared by the kernel's config
 * reader and the ledger so the gate and the ledger can never read the key differently: an object
 * with only `gate` (boolean), `toolClasses` (class -> array of compiling expressions) and `map`
 * (connector id -> server name or names, M70; read by doctor, never by the gate). Anything
 * else invalidates the WHOLE key, which then reads as absent: the gate stays on, and neither the
 * gate nor the ledger applies any override from it.
 */
export function validConnectors(v) {
  if (!isObj(v) || !Object.keys(v).every((k) => k === 'gate' || k === 'toolClasses' || k === 'map')) return false;
  if ('gate' in v && typeof v.gate !== 'boolean') return false;
  const named = (n) => typeof n === 'string' && n !== '';
  if ('map' in v && !(isObj(v.map) && Object.values(v.map).every((n) => [n].flat().every(named) && [n].flat().length))) return false;
  if (!('toolClasses' in v)) return true;
  if (!isObj(v.toolClasses)) return false;
  return Object.entries(v.toolClasses).every(([cls, list]) => CLASSES.includes(cls) && Array.isArray(list)
    && list.every((p) => {
      if (typeof p !== 'string' || !p) return false;
      try { new RegExp(p); return true; } catch { return false; }
    }));
}

/**
 * Project overrides from `.emberdoor/config.json` `connectors.toolClasses`:
 * `{ "read": ["^mcp__analytics__run_report$"], "irreversible": [...] }`, each a case-insensitive
 * expression over the FULL tool name. Returns [{ cls, re }]; an entry that does not compile, or
 * names no known class, is dropped (and reported by `emberdoor doctor`, not here).
 */
export function compileToolClasses(toolClasses) {
  const out = [];
  if (!isObj(toolClasses)) return out;
  for (const cls of CLASSES) {
    for (const p of Array.isArray(toolClasses[cls]) ? toolClasses[cls] : []) {
      if (typeof p !== 'string' || !p) continue;
      try { out.push({ cls, re: new RegExp(p, 'i') }); } catch { /* dropped */ }
    }
  }
  return out;
}

/**
 * True when the words say that the tool starts a workflow, a pipeline or a job: such a run can deploy to production, and the
 * name does not say which one it starts. `verbBefore` holds the verbs that are also nouns (`cancel_workflow_run` starts nothing).
 */
function startsWork(ws, starts) {
  if (!starts) return false;
  const what = ws.findIndex((w) => words(starts.what).includes(w));
  return what >= 0 && (ws.some((w) => words(starts.verb).includes(w)) || ws.slice(0, what).some((w) => words(starts.verbBefore).includes(w)));
}

/**
 * Classify one tool name. Returns null for a non-connector name, else
 * { class, server, operation, gated, basis } where `basis` says which rule decided:
 * `config`, `server`, `action`, `irreversible-word`, `starts-work`, `outward-word`, `read-word`, `default` or `no-table`.
 * A project override is consulted first, so a project can demote a default; among several
 * overrides the most severe wins.
 *
 * An override written while the product had another name still applies to our own tools, but only
 * if it makes the call `outward` or `irreversible`: a `read` or `local` one is an exemption, and
 * an exemption holds for the name it was written for and no other.
 */
export function classifyTool(name, table, overrides = []) {
  const parts = splitToolName(name);
  if (!parts) return null;
  const result = (cls, basis) => ({ class: cls, ...parts, gated: GATED.has(cls), basis });

  let forced = null;
  const aliases = toolAliases(name);
  const applies = (o) => o.re.test(name)
    || (GATED.has(o.cls) && aliases.some((a) => mentionsNameOf(o.re.source, a) && o.re.test(a)));
  for (const o of overrides) {
    if (applies(o) && (!forced || SEVERITY[o.cls] > SEVERITY[forced])) forced = o.cls;
  }
  if (forced) return result(forced, 'config');
  if (!table) return result('outward', 'no-table');

  for (const s of table.servers) {
    if (new RegExp(s.pattern).test(parts.server)) return result(s.class, 'server');
  }
  const ws = operationWords(parts.operation);
  // Operations that act although a read verb leads them (M70: `fetch_data_source`).
  const action = (table.actions ?? []).find((a) => a.operation === ws.join('_')
    && (!a.server || new RegExp(a.server, 'i').test(parts.server)));
  if (action) return result(action.class, 'action');
  const ops = table.operations;
  // A leading read verb decides (`get_message`, `get_release`: the later words are nouns), unless
  // the name chains a second verb with `and`/`or` (`get_or_create_customer`), which is judged whole.
  if (ws.length && words(ops.read.firstWord).includes(ws[0]) && !ws.some((w) => CHAINS.has(w))) return result('read', 'read-word');
  if (ws.some((w) => words(ops.irreversible.anyWord).includes(w))) return result('irreversible', 'irreversible-word');
  if (startsWork(ws, ops.irreversible.startsWork)) return result('irreversible', 'starts-work');
  if (ws.some((w) => words(ops.outward.anyWord).includes(w))) return result('outward', 'outward-word');
  return result(table.default, 'default');
}

/* ------------------------------------------------------------ approver attestation */

const person = (v) => (typeof v === 'string' ? v.trim().toLowerCase() : '');

/** True when an attestation's `tool` names this tool: the exact name, or a prefix ending in `*`. */
function toolMatches(pattern, name) {
  if (typeof pattern !== 'string' || !pattern) return false;
  return pattern.endsWith('*') ? name.startsWith(pattern.slice(0, -1)) : pattern === name;
}

/**
 * The approver attestation for a tool from a parsed `.emberdoor/approvals.json`
 * (`{ "approvals": [{ tool, preparer, approver, expires, ref }] }`), mirroring overrides.json:
 * an entry with no `expires` never expired and is therefore `invalid`, never honoured.
 *
 * Returns { state, entry } with state:
 *   active        unexpired, preparer and approver both named and different
 *   same-person   preparer and approver are the same person (case-insensitive) or one is missing
 *   expired       `expires` is before today
 *   invalid       no `expires`
 *   none          no entry names this tool
 * When several entries match, an active one wins; otherwise the first problem is reported.
 *
 * An attestation is a RECORD, not authentication: the hook payload carries no user identity,
 * so nothing here proves that the person named as approver approved. It makes the two-person
 * rule visible, reviewable in git and expiring.
 */
export function findApproval(doc, name, today) {
  const list = isObj(doc) && Array.isArray(doc.approvals) ? doc.approvals.filter(isObj) : [];
  const matching = list.filter((a) => toolMatches(a.tool, name));
  if (!matching.length) return { state: 'none', entry: null };
  const judge = (a) => {
    if (typeof a.expires !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(a.expires)) return 'invalid';
    if (a.expires < today) return 'expired';
    const p = person(a.preparer);
    const ap = person(a.approver);
    if (!p || !ap || p === ap) return 'same-person';
    return 'active';
  };
  const judged = matching.map((a) => ({ state: judge(a), entry: a }));
  return judged.find((j) => j.state === 'active') || judged[0];
}

/** Read `.emberdoor/approvals.json`; anything unreadable or not an object reads as no attestation. */
export function readApprovals(file) {
  try {
    const doc = JSON.parse(readPlain(file).replace(/^﻿/, ''));
    return isObj(doc) ? doc : {};
  } catch {
    return {};
  }
}
