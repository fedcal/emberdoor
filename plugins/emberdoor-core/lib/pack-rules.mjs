/**
 * Per-file pack rules for pack.v1, pack.v2 and pack.v4 (ROADMAP M12, §4.7). Node standard library only.
 * The loader (lib/packs.mjs) and scripts/validate-assets.mjs both call packProblems(), so the
 * two can never disagree about what a valid pack is.
 *
 *   packFormat(doc)                'pack.v1' (no "schema" key), 'pack.v2' to 'pack.v5', or null (rejected).
 *   packProblems(doc, {file})      [{ level: 'error' | 'unverified' | 'warning', message }]. An error
 *                                  rejects the pack. 'unverified' loads it with the item labelled
 *                                  [UNVERIFIED] (a crosswalk without source and sourceDate);
 *                                  validate-assets treats it as an error for a shipped pack.
 *                                  'warning' is a pack.v1 fact outside the §4 vocabulary: v1 never
 *                                  checked it and a shipped pack has one, so the pack still loads
 *                                  and the fact always evaluates as unknown (never guessed).
 *   predicateFacts(pred)           every fact a predicate names.
 *   factKnown(fact, format)        whether the vocabulary has the fact.
 *
 * Rules the pack.v2 schema subset cannot express live here: crosswalk sources, no rate value,
 * retention as a pointer, adoption facts and no `always` for a voluntary standard, per-kind check
 * fields and check-id length. pack.v1 gains the theme enum and the unknown-key check that
 * validatePacks never had (research-04 §6.1), without changing any field it accepts.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { validate, loadSchema } from './emberdoor.mjs';
import { specProblem } from './check-kinds.mjs';
import { stackProblems } from './stack-packs/rules.mjs';
import { industryProblems, isIndustryFact } from './industry-pack.mjs';
import { shown, shownJson } from './write-rules.mjs';

export const UNVERIFIED = '[UNVERIFIED]';
export const V1_THEMES = Object.freeze(['governance', 'privacy', 'security', 'ai', 'accessibility', 'licensing', 'records', 'resilience', 'consumer']);
export const V2_THEMES = Object.freeze([...V1_THEMES, 'tax', 'accounting', 'employment', 'marketing', 'quality', 'continuity', 'integrity', 'environment', 'health-safety', 'service', 'project']);
export const SEVERITIES = Object.freeze(['critical', 'high', 'medium', 'low']);
export const V1_TOP_KEYS = Object.freeze(['pack', 'controls']);
export const V1_HEADER_KEYS = Object.freeze(['id', 'name', 'scope', 'lastReviewed', 'sources', 'verificationRequired']);
export const V1_CONTROL_KEYS = Object.freeze(['controlId', 'theme', 'instrument', 'requirement', 'appliesWhen', 'evidenceHints', 'severity', 'unverifiedCitation']);
export const PREDICATE_KEYS = Object.freeze(['always', 'allOf', 'anyOf', 'noneOf']);

/** PACK-FORMAT.md §4, verbatim. A test parses that table and asserts this copy matches it. */
export const V1_FACTS = Object.freeze({
  data: ['personal', 'special-category', 'health', 'biometric', 'children', 'financial', 'location', 'communications-content', 'employee', 'pseudonymised-only'],
  users: ['consumer', 'employee', 'business', 'public-sector', 'minors'],
  markets: ['eu', 'it', 'uk', 'us', 'us-ca', 'canada', 'brazil', 'india', 'japan', 'australia', 'china', 'other'],
  deployment: ['eu', 'us', 'multi-region', 'saas', 'on-prem-customer', 'mobile-app', 'desktop-app', 'embedded-device'],
  sector: ['health', 'finance', 'insurance', 'public', 'education', 'energy', 'transport', 'telecom', 'water', 'digital-infrastructure', 'manufacturing'],
  product: ['web-ui', 'api-only', 'mobile-app', 'desktop-app', 'cli', 'library', 'binary-distributed', 'connected-device', 'ai-system', 'genai-feature', 'ai-decisions-about-people', 'biometric-identification', 'automated-employment-decisions', 'credit-scoring', 'ad-tech', 'payments', 'marketing-email'],
  org: ['controller', 'processor', 'sub-processor', 'public-body', 'us-public-company', 'sells-to-us-federal', 'sells-to-eu-public-sector', 'employees-in-eu', 'financial-entity', 'us-hipaa-regulated', 'us-health-records-vendor'],
  supplychain: ['third-party-oss', 'distributes-software', 'saas-only', 'accepts-external-contributions', 'ships-model-weights'],
  transfers: ['outside-eea', 'to-us', 'to-china', 'intra-group'],
});
/**
 * What a yes to one fact means for others, only in a control whose `appliesWhen` names that fact (PACK-FORMAT.md §4).
 * A no or a missing answer means nothing.
 */
export const IMPLIED_FACTS = Object.freeze({
  'org.us-hipaa-regulated': Object.freeze(['markets.us', 'sector.health']),
  'org.us-health-records-vendor': Object.freeze(['markets.us', 'data.health']),
});
/** pack.v2 adds two open namespaces (PACK-FORMAT.v2.md §4): adoption of a standard, and site facts. */
export const V2_OPEN_NAMESPACES = Object.freeze(['adopts', 'site']);

const SCHEMA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'schemas');
const OPEN_FACT = /^(adopts|site)\.[a-z0-9][a-z0-9-]*$/;
const KEBAB = /^[a-z0-9][a-z0-9-]*$/;
const SCRIPT_EXT = /\.(mjs|js|cjs)$/;
const RATE_KEY = /(rate|rates|percent|percentage)$/i;
const RETENTION_KEY = /retention/i;
const YEAR_COUNT = /^\s*\d+(\.\d+)?\s*(y|yr|yrs|year|years|anni|anno|months?|days?)?\s*$/i;
const CHECK_ID_MAX = 80;

/** pack.v4 is pack.v2 plus the day and the text a control was read against: one set of rules serves both. */
export const LEGAL_FORMATS = Object.freeze(['pack.v2', 'pack.v4']);
const legalSchemas = new Map();
const legalSchema = (format) => {
  if (!legalSchemas.has(format)) legalSchemas.set(format, loadSchema(format, SCHEMA_DIR));
  return legalSchemas.get(format);
};
let v3Schema = null;
const schemaV3 = () => (v3Schema ??= loadSchema('pack.v3', SCHEMA_DIR));
let v5Schema = null;
const schemaV5 = () => (v5Schema ??= loadSchema('pack.v5', SCHEMA_DIR));

export function packFormat(doc) {
  if (doc === null || typeof doc !== 'object' || Array.isArray(doc)) return null;
  if (!('schema' in doc)) return 'pack.v1';
  return [...LEGAL_FORMATS, 'pack.v3', 'pack.v5'].includes(doc.schema) ? doc.schema : null;
}

export function predicateFacts(pred) {
  if (!pred || typeof pred !== 'object') return [];
  return ['allOf', 'anyOf', 'noneOf'].flatMap((k) => (Array.isArray(pred[k]) ? pred[k] : []));
}

export function factKnown(fact, format = 'pack.v1') {
  const [ns, name, ...rest] = String(fact).split('.');
  if (rest.length) return false;
  if (V1_FACTS[ns]?.includes(name)) return true;
  if (format === 'pack.v5') return isIndustryFact(fact);
  return LEGAL_FORMATS.includes(format) && OPEN_FACT.test(fact);
}

/** The keys that are not allowed, as a message may repeat them. */
const unknownKeys = (obj, allowed) => Object.keys(obj ?? {}).filter((k) => !allowed.includes(k)).map(shown);

function predicateProblems(pred, where, format, out) {
  if (!pred || typeof pred !== 'object' || Array.isArray(pred)) return;
  const keys = Object.keys(pred);
  if (!keys.length) out.push({ level: 'error', message: `${where}: appliesWhen has no condition` });
  for (const k of unknownKeys(pred, PREDICATE_KEYS)) out.push({ level: 'error', message: `${where}: appliesWhen has unknown key "${k}"` });
  for (const fact of predicateFacts(pred)) {
    if (!factKnown(fact, format)) out.push({ level: format === 'pack.v1' ? 'warning' : 'error', message: `${where}: appliesWhen names "${fact}", which is not in the fact vocabulary` });
  }
}

function v1Problems(doc, id) {
  const out = [];
  const header = doc.pack ?? {};
  for (const k of unknownKeys(doc, V1_TOP_KEYS)) out.push({ level: 'error', message: `unknown top-level key "${k}" (pack.v1 carries only pack and controls; a pack.v2 file starts with "schema": "pack.v2")` });
  for (const k of unknownKeys(header, V1_HEADER_KEYS)) out.push({ level: 'error', message: `pack header has unknown key "${k}"` });
  for (const k of ['id', 'name', 'scope', 'verificationRequired']) if (!header[k]) out.push({ level: 'error', message: `pack header missing "${k}"` });
  if (!('lastReviewed' in header)) out.push({ level: 'error', message: 'pack header must carry "lastReviewed"' });
  if (!Array.isArray(header.sources)) out.push({ level: 'error', message: 'pack header must carry a "sources" array' });
  if (id && header.id && header.id !== id) out.push({ level: 'error', message: `pack id "${header.id}" does not equal the filename "${id}"` });
  if (!Array.isArray(doc.controls) || !doc.controls.length) {
    out.push({ level: 'error', message: 'pack has no controls' });
    return out;
  }
  for (const c of doc.controls) {
    const where = `control ${c?.controlId ?? '(no id)'}`;
    for (const k of unknownKeys(c, V1_CONTROL_KEYS)) out.push({ level: 'error', message: `${where}: unknown key "${k}" (pack.v1 keys only; new fields need pack.v2)` });
    for (const k of ['controlId', 'theme', 'instrument', 'requirement']) if (!c?.[k]) out.push({ level: 'error', message: `${where}: missing "${k}"` });
    if (c?.controlId && !KEBAB.test(c.controlId)) out.push({ level: 'error', message: `${where}: controlId is not kebab-case` });
    if (c?.theme && !V1_THEMES.includes(c.theme)) out.push({ level: 'error', message: `${where}: theme "${c.theme}" is not one of ${V1_THEMES.join(', ')}` });
    if (c?.severity !== undefined && !SEVERITIES.includes(c.severity)) out.push({ level: 'error', message: `${where}: severity "${c.severity}" is not one of ${SEVERITIES.join(', ')}` });
    predicateProblems(c?.appliesWhen, where, 'pack.v1', out);
  }
  return out;
}

/** Walk the data block: no rate value, and retention only as a pointer. */
function dataProblems(value, at, out) {
  if (Array.isArray(value)) { value.forEach((v, i) => dataProblems(v, `${at}[${i}]`, out)); return; }
  if (value === null || typeof value !== 'object') return;
  for (const [k, v] of Object.entries(value)) {
    const here = `${at}.${k}`;
    const numeric = (x) => typeof x === 'number' || (typeof x === 'string' && /^\s*-?\d+([.,]\d+)?\s*%?\s*$/.test(x));
    if (RATE_KEY.test(k) && (numeric(v) || (Array.isArray(v) && v.some(numeric)))) {
      out.push({ level: 'error', message: `${here}: a pack never ships a rate value; point at it with rateTableSource` });
    }
    if (RETENTION_KEY.test(k) && (typeof v === 'number' || (typeof v === 'string' && YEAR_COUNT.test(v)))) {
      out.push({ level: 'error', message: `${here}: retention is a pointer to its source, never a period count` });
    }
    dataProblems(v, here, out);
  }
}

function checkProblems(control, where, out) {
  const ids = new Set();
  for (const check of control.checks ?? []) {
    const at = `${where} check ${check.id}`;
    if (ids.has(check.id)) out.push({ level: 'error', message: `${at}: duplicate check id` });
    ids.add(check.id);
    if (`${control.controlId}-${check.id}`.length > CHECK_ID_MAX) out.push({ level: 'error', message: `${at}: "${control.controlId}-${check.id}" is longer than ${CHECK_ID_MAX} characters, the check-result.v1 checkId limit` });
    if (check.kind === 'script') {
      const bad = ['pattern', 'flags', 'path', 'equals', 'expect'].filter((k) => k in check);
      if (bad.length) out.push({ level: 'error', message: `${at}: ${bad.join(', ')} do not apply to a script check` });
      const t = String(check.target).replace(/\\/g, '/');
      if (path.isAbsolute(t) || path.win32.isAbsolute(t) || t.split('/').includes('..') || !SCRIPT_EXT.test(t)) {
        out.push({ level: 'error', message: `${at}: a script target is a .mjs, .js or .cjs file inside the plugin root` });
      }
    } else {
      if ('args' in check) out.push({ level: 'error', message: `${at}: args apply to a script check only` });
      const problem = specProblem(check);
      if (problem) out.push({ level: 'error', message: `${at}: ${problem}` });
    }
  }
}

function v2ControlProblems(c, where, kind, out) {
  if ('checkedOn' in c !== 'source' in c) out.push({ level: 'error', message: `${where}: checkedOn and source go together: a day with no text, or a text with no day, says nothing` });
  if (kind === 'standard' && !String(c.controlId).startsWith('std-')) out.push({ level: 'error', message: `${where}: a standard control id is std-<standard>-<edition>-<clause>-<short>` });
  if (kind === 'standard' && c.appliesWhen?.always === true) out.push({ level: 'error', message: `${where}: a voluntary standard never applies with always: true; key it on an adopts.* fact` });
  predicateProblems(c.appliesWhen, where, 'pack.v2', out);
  for (const m of c.mapsTo ?? []) {
    if (!m.source || !m.sourceDate) out.push({ level: 'unverified', message: `${where}: mapsTo ${m.controlId} has no ${!m.source ? 'source' : 'sourceDate'}; it is ${UNVERIFIED}` });
  }
  checkProblems(c, where, out);
}

function v2Problems(doc, id) {
  const { schema, dir } = legalSchema(doc.schema);
  const out = validate(schema, doc, { schemaDir: dir }).map((message) => ({ level: 'error', message }));
  if (out.length) return out;
  const header = doc.pack;
  if (id && header.id !== id) out.push({ level: 'error', message: `pack id "${header.id}" does not equal the filename "${id}"` });
  if (header.parent && header.parent === header.id) out.push({ level: 'error', message: 'a pack cannot be its own parent' });
  for (const s of header.sources) if (s.checkedOn === null && !s.note) out.push({ level: 'error', message: `source ${s.url}: nobody has read it (checkedOn is null), so a note must say why it is listed` });
  predicateProblems(header.appliesWhen, 'pack', 'pack.v2', out);
  if (header.kind === 'standard') {
    const facts = predicateFacts(header.appliesWhen);
    if (!header.appliesWhen || header.appliesWhen.always === true || !facts.some((f) => f.startsWith('adopts.'))) {
      out.push({ level: 'error', message: 'a standard pack applies by adoption: pack.appliesWhen must name an adopts.* fact and never use always' });
    }
  }
  const seen = new Set();
  const subs = new Set();
  const all = [...doc.controls.map((c) => [c, `control ${c.controlId}`])];
  for (const s of doc.subdivisions ?? []) {
    if (subs.has(s.id)) out.push({ level: 'error', message: `subdivision ${s.id}: duplicate id` });
    subs.add(s.id);
    if (header.kind === 'standard' && s.appliesWhen.always === true) out.push({ level: 'error', message: `subdivision ${s.id}: a voluntary standard never applies with always: true` });
    predicateProblems(s.appliesWhen, `subdivision ${s.id}`, 'pack.v2', out);
    all.push(...s.controls.map((c) => [c, `subdivision ${s.id} control ${c.controlId}`]));
  }
  for (const [c, where] of all) {
    if (seen.has(c.controlId)) out.push({ level: 'error', message: `${where}: duplicate controlId` });
    seen.add(c.controlId);
    v2ControlProblems(c, where, header.kind, out);
  }
  if (!all.length && !doc.data) out.push({ level: 'error', message: 'a pack carries at least one control or a data block' });
  if (doc.data) dataProblems(doc.data, 'data', out);
  return out;
}

/**
 * pack.v3: the schema, then the rules of its kind. A script or a page a stack pack names is looked for in
 * the plugin that holds the file, so it needs `file`. The schema describes the industry kind too, which is
 * written as pack.v5: one in this format is refused rather than loaded and half read.
 */
function v3Problems(doc, id, file) {
  const { schema, dir } = schemaV3();
  const shape = validate(schema, doc, { schemaDir: dir });
  if (shape.length) return shape.map((message) => ({ level: 'error', message }));
  const problems = doc.pack.kind === 'stack'
    ? stackProblems(doc, { id, pluginRoot: file ? path.dirname(path.dirname(path.resolve(file))) : null })
    : [`no reader for a pack of kind "${doc.pack.kind}" is in this format: an industry pack is written as pack.v5`];
  return problems.map((message) => ({ level: 'error', message }));
}

/** pack.v5: an industry. It has no controls: a duty is a control of a jurisdiction pack, and this file points at it. */
function v5Problems(doc, id) {
  const { schema, dir } = schemaV5();
  const always = [doc.pack, ...(Array.isArray(doc.records) ? doc.records : [])].some((x) => x?.appliesWhen && 'always' in x.appliesWhen);
  const problems = [
    ...('controls' in doc || 'subdivisions' in doc ? ['an industry pack contains no controls: link the control of a jurisdiction pack in references'] : []),
    ...(always || !doc.pack?.appliesWhen ? ['an industry pack never loads unconditionally: appliesWhen names facts'] : []),
    ...validate(schema, doc, { schemaDir: dir }),
  ];
  const found = problems.length ? problems : industryProblems(doc, { id, known: (f) => factKnown(f, 'pack.v5') });
  return found.map((message) => ({ level: 'error', message }));
}

/** Every problem with one pack document. `file` (optional) supplies the id the filename implies. */
export function packProblems(doc, { file = null } = {}) {
  const id = file ? path.basename(file, '.json') : null;
  const format = packFormat(doc);
  if (format === null) {
    const said = doc && typeof doc === 'object' ? shownJson(doc.schema) : typeof doc;
    return [{ level: 'error', message: `unknown pack format ${said}: this loader reads pack.v1 (no "schema" key), pack.v2, pack.v3, pack.v4 and pack.v5` }];
  }
  const problems = format === 'pack.v5' ? v5Problems(doc, id) : format === 'pack.v3' ? v3Problems(doc, id, file) : format === 'pack.v1' ? v1Problems(doc, id) : v2Problems(doc, id);
  // The messages name ids and values of the pack: one that holds what looks like a credential is not repeated.
  return problems.map((p) => ({ ...p, message: shown(p.message) }));
}
