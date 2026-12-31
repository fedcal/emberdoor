/**
 * What a register description (register.1) may say. Node standard library only.
 *
 *   descriptionProblems(d, { acts })   every reason the description cannot be used, as sentences.
 *   linkProblems(d, find)              the same for its rules about other registers, once those are
 *                                      loaded: find(id) is another description, or undefined.
 *
 * A description is data shipped by a plugin in registers/<id>.json. It is refused whole when it is
 * wrong: a rule that silently did nothing would make a clean result mean less than it says.
 */

import { confineTarget } from './check-kinds.mjs';
import { COMPARISONS, TYPE_NAMES, instant, isDate, isFilled, isObject, valueProblems } from './register-values.mjs';

export const FORMAT = 'register.1';
export const ID = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const FIELD = /^[a-z][A-Za-z0-9]*$/;
const KEY_PATH = /^[a-z][A-Za-z0-9]*(\.[A-Za-z][A-Za-z0-9]*)+$/;
/** Fields every register has without declaring them. */
export const BUILT_IN = Object.freeze({
  id: { type: 'text', about: 'A short name for this row, different from every other.', required: true },
  notes: { type: 'text', about: 'Anything a reader should know.' },
});
const PATTERN_MAX = 200;
const NEVER_FUTURE = '9999-12-31';
/** A name every object already has ("constructor") would read as filled in a row that leaves it out. */
const taken = (name) => name in {};
const own = (o, k) => (isObject(o) && Object.hasOwn(o, k) ? o[k] : undefined);
const inner = (spec) => (spec?.type === 'list' ? spec.of : spec);
const SETTING_TYPES = ['number', 'text', 'list'];
const ROOT_KEYS = ['format', 'id', 'title', 'purpose', 'boundary', 'requirements', 'regulated', 'settings', 'fields', 'rules', 'example', 'exampleOn'];
// States are read as facts, so a word that sounds like a ruling is refused (REQ-CONS-IND-008).
const VERDICT = /^(non-?)?(compliant|certified|approved|safe|legal|lawful|conformant|audited)$/i;
const TYPE_KEYS = {
  text: ['pattern'], number: ['min', 'max', 'whole'], date: ['notFuture'], time: ['notFuture'],
  choice: ['values'], ref: ['to'], path: ['file'], list: ['of', 'min', 'max'],
};
/**
 * For each rule kind: the keys it needs, then the keys it may have. `permission: true` says that the date
 * ends something a person allowed: once it has passed today, no --on brings it back. `within` turns `due`
 * from "the date has passed" into "the date comes in the next N days": a number, a setting or a field. Any rule
 * may have `advice: true`: it is printed and changes no exit code. A rule added to a register that people already
 * fill starts so, and fails from the next minor release.
 */
export const RULE_KEYS = Object.freeze({
  need: [['when', 'fields'], []],
  forbid: [['when'], ['permission']],
  due: [['field'], ['when', 'permission', 'within']],
  age: [['field', 'max', 'unit'], ['when']],
  compare: [['field', 'is', 'than'], ['when']],
  unique: [['fields'], ['when']],
  agree: [['by', 'fields'], ['when']],
  count: [[], ['by', 'when', 'min', 'max']],
  total: [['field', 'is', 'than'], ['by', 'when']],
  covered: [['register', 'field'], ['when']],
  files: [['match', 'field'], []],
});

const unknownKeys = (o, allowed) => Object.keys(o).filter((k) => !allowed.includes(k));
const strings = (v) => Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string' && x.trim());

function fieldProblems(at, spec, nested = false) {
  if (!isObject(spec)) return [`${at} must be an object`];
  if (!TYPE_NAMES.includes(spec.type)) return [`${at}.type must be one of ${TYPE_NAMES.join(', ')}`];
  const out = [];
  const extra = unknownKeys(spec, ['type', ...(nested ? [] : ['about', 'required']), ...(TYPE_KEYS[spec.type] ?? [])]);
  if (extra.length) out.push(`${at} does not take ${extra.join(', ')} for type ${spec.type}`);
  if (!nested && !isFilled(spec.about)) out.push(`${at}.about must say what to write there`);
  for (const k of ['required', 'whole', 'notFuture', 'file']) if (spec[k] !== undefined && typeof spec[k] !== 'boolean') out.push(`${at}.${k} must be true or false`);
  for (const k of ['min', 'max']) if (spec[k] !== undefined && typeof spec[k] !== 'number') out.push(`${at}.${k} must be a number`);
  if (spec.min > spec.max) out.push(`${at}: min is above max, so nothing fits`);
  if (spec.type === 'choice') {
    if (!strings(spec.values)) out.push(`${at}.values must list the allowed words`);
    else for (const v of spec.values) if (VERDICT.test(v)) out.push(`${at}.values holds "${v}", which reads as a ruling: write what happened instead`);
  }
  if (spec.type === 'ref' && !ID.test(spec.to ?? '')) out.push(`${at}.to must be the id of a register`);
  if (spec.type === 'list') {
    if (spec.of?.type === 'list') out.push(`${at}.of cannot be a list: use a second register with a ref`);
    else out.push(...fieldProblems(`${at}.of`, spec.of, true));
  }
  if (spec.pattern !== undefined) {
    if (typeof spec.pattern !== 'string' || !spec.pattern || spec.pattern.length > PATTERN_MAX) out.push(`${at}.pattern must be 1 to ${PATTERN_MAX} characters`);
    // Compiled alone as well: "a)|(?:b" is no pattern, but inside our own brackets it would escape them.
    else for (const p of [spec.pattern, `^(?:${spec.pattern})$`]) try { new RegExp(p, 'u'); } catch (e) { out.push(`${at}.pattern does not compile: ${e.message}`); break; }
  }
  return out;
}

const SINGLE = ['text', 'number', 'boolean', 'date', 'time', 'choice', 'person', 'path', 'link', 'ref'];

/** Why a row can never hold this value in this field, or null. */
function neverHolds(spec, v) {
  if (!SINGLE.includes(spec.type)) return `is a ${spec.type}: a condition can only ask whether it is filled`;
  if (spec.type === 'choice' && !spec.values.includes(v)) return `waits for "${v}", which is not one of its values`;
  const wrong = valueProblems(spec, v, { files: false, on: NEVER_FUTURE })[0];
  return wrong ? `waits for a value it never holds: ${wrong.message}` : null;
}

function conditionProblems(at, when, known) {
  if (!isObject(when) || !Object.keys(when).length) return [`${at} must be an object naming at least one field`];
  const out = [];
  for (const [field, want] of Object.entries(when)) {
    const spec = known ? own(known, field) : null;
    if (known && !spec) { out.push(`${at} names the field "${field}", which is not declared`); continue; }
    const scalar = (v) => ['string', 'number', 'boolean'].includes(typeof v);
    const list = (v) => Array.isArray(v) && v.length > 0 && v.every(scalar);
    const [op, ...more] = isObject(want) ? Object.keys(want) : [];
    const ok = isObject(want)
      ? !more.length && ((op === 'not' && (scalar(want.not) || list(want.not))) || (['filled', 'past'].includes(op) && typeof want[op] === 'boolean'))
      : scalar(want) || list(want);
    if (!ok) { out.push(`${at}.${field} is not a condition`); continue; }
    if (!spec || op === 'filled') continue;
    if (op === 'past') { if (!MOMENT.includes(spec.type)) out.push(`${at}.${field}: past needs a date`); continue; }
    for (const v of [].concat(isObject(want) ? want.not : want)) {
      const never = neverHolds(spec, v);
      if (never) out.push(`${at}.${field} ${never}`);
    }
  }
  return out;
}

const MOMENT = ['date', 'time'];
/** What a value can be compared with: numbers, moments, true or false, or words. */
const classOf = (type) => (type === 'number' || type === 'boolean' ? type : MOMENT.includes(type) ? 'moment' : 'words');

/** A value, { setting } or { field } on the right of a rule: why it has the wrong form, or nothing. */
function operandProblems(at, v, d, { type }) {
  if (!isObject(v)) {
    const ok = type === 'list' ? Array.isArray(v) : typeof v === type;
    return ok && !(typeof v === 'number' && v < 0) ? [] : [`${at} has the wrong form`];
  }
  const [k, ...more] = Object.keys(v);
  if (more.length || k !== 'setting') return [`${at} must be a value or { "setting": ... }`];
  const s = own(d.settings, v.setting);
  if (!s) return [`${at} names the setting "${v.setting}", which is not declared`];
  return s.type === type ? [] : [`${at} needs a setting of type ${type}, and "${v.setting}" is ${s.type}`];
}

function compareProblems(at, r, d, known) {
  const spec = known[r.field];
  if (!SINGLE.includes(spec.type)) return [`${at}.field is a ${spec.type}, which cannot be compared`];
  const kind = classOf(spec.type);
  const order = !['=', '!='].includes(r.is);
  if (order && !['number', 'moment'].includes(kind)) return [`${at}: ${r.is} needs numbers or dates, and "${r.field}" is ${spec.type}`];
  if (isObject(r.than) && Object.keys(r.than).join() === 'field') {
    const other = own(known, r.than.field);
    if (!other) return [`${at}.than names the field "${r.than.field}", which is not declared`];
    if (r.than.field === r.field) return [`${at} compares "${r.field}" with itself`];
    if (!SINGLE.includes(other.type) || classOf(other.type) !== kind) return [`${at}: "${r.field}" (${spec.type}) and "${r.than.field}" (${other.type}) cannot be compared`];
    return !order && kind === 'moment' && other.type !== spec.type ? [`${at}: a day and a moment are never the same`] : [];
  }
  if (isObject(r.than)) return operandProblems(`${at}.than`, r.than, d, { type: kind === 'number' ? 'number' : 'text' });
  if (kind === 'moment' && order) return instant(r.than) === null ? [`${at}.than must be a date or a time`] : [];
  const never = order ? (typeof r.than === 'number' ? null : 'needs a number') : neverHolds(spec, r.than);
  return never ? [`${at}.than ${never}`] : [];
}

/** Rules whose other side is a register of its own. */
export function linkProblems(d, find) {
  const known = (o) => ({ ...BUILT_IN, ...o.fields });
  return d.rules.flatMap((r, i) => {
    const other = r.kind === 'covered' && r.when ? find(r.register) : null;
    return other ? conditionProblems(`rules[${i}].when`, r.when, known(other)) : [];
  });
}

function ruleProblems(at, r, d, known) {
  if (!isObject(r) || !Object.hasOwn(RULE_KEYS, r.kind)) return [`${at}.kind must be one of ${Object.keys(RULE_KEYS).join(', ')}`];
  const [need, may] = RULE_KEYS[r.kind];
  const out = need.filter((k) => r[k] === undefined).map((k) => `${at} needs "${k}"`);
  const extra = unknownKeys(r, ['id', 'kind', 'why', 'advice', ...need, ...may]);
  if (extra.length) out.push(`${at} does not take ${extra.join(', ')} for kind ${r.kind}`);
  if (!ID.test(r.id ?? '')) out.push(`${at}.id must be kebab-case`);
  if (r.advice !== undefined && r.advice !== true) out.push(`${at}.advice is true, or left out`);
  if (!isFilled(r.why)) out.push(`${at}.why must be the sentence the person reads`);
  if (out.length) return out;
  for (const k of ['fields', 'by']) {
    if (r[k] === undefined) continue;
    if (!strings(r[k])) out.push(`${at}.${k} must list fields`);
    else for (const f of r[k]) if (!own(known, f)) out.push(`${at}.${k} names the field "${f}", which is not declared`);
  }
  if (r.field !== undefined && !own(known, r.field)) return [...out, `${at}.field names "${r.field}", which is not declared`];
  if (r.when !== undefined) out.push(...conditionProblems(`${at}.when`, r.when, r.kind === 'covered' ? null : known));
  if (['due', 'age'].includes(r.kind) && !MOMENT.includes(known[r.field].type)) out.push(`${at}.field must be a date or a time`);
  if (r.permission !== undefined && r.permission !== true) out.push(`${at}.permission must be true, or left out`);
  if (r.permission && r.kind === 'forbid' && !(isObject(r.when) && Object.values(r.when).some((w) => isObject(w) && w.past === true))) {
    out.push(`${at}.permission needs a date that can be past in "when"`);
  }
  if (r.within !== undefined) {
    if (r.permission) out.push(`${at} cannot take both permission and within`);
    if (isObject(r.within) && Object.keys(r.within).join() === 'field') {
      if (own(known, r.within.field)?.type !== 'number') out.push(`${at}.within must name a number field`);
    } else out.push(...operandProblems(`${at}.within`, r.within, d, { type: 'number' }));
  }
  if (r.kind === 'age') {
    if (!['days', 'hours'].includes(r.unit)) out.push(`${at}.unit must be days or hours`);
    if (r.unit === 'hours' && known[r.field].type === 'date') out.push(`${at} counts hours, so its field must be a time`);
    out.push(...operandProblems(`${at}.max`, r.max, d, { type: 'number' }));
  }
  if (r.kind === 'agree' && !out.length && r.fields.every((f) => r.by.includes(f))) out.push(`${at} asks whether rows agree on what groups them`);
  if (['compare', 'total'].includes(r.kind) && !COMPARISONS.includes(r.is)) out.push(`${at}.is must be one of ${COMPARISONS.join(', ')}`);
  else if (r.kind === 'compare') out.push(...compareProblems(at, r, d, known));
  else if (r.kind === 'total') {
    if (known[r.field].type !== 'number') out.push(`${at}.field must be a number`);
    if (typeof r.than !== 'number') out.push(...operandProblems(`${at}.than`, r.than, d, { type: 'number' }));
  }
  if (r.kind === 'count') {
    for (const k of ['min', 'max']) if (r[k] !== undefined) out.push(...operandProblems(`${at}.${k}`, r[k], d, { type: 'number' }));
    if (r.max === undefined && !isFilled(r.min || undefined)) out.push(`${at} needs a max, or a min above 0`);
    if (r.min > r.max) out.push(`${at}: min is above max, so no count fits`);
  }
  if (r.kind === 'files') {
    if (!['path', 'evidence', 'source'].includes(inner(known[r.field]).type)) out.push(`${at}.field must hold paths`);
    out.push(...operandProblems(`${at}.match`, r.match, d, { type: 'list' }));
    if (Array.isArray(r.match) && (!r.match.length || !r.match.every((g) => confineTarget(g)))) out.push(`${at}.match must list globs inside the project`);
  }
  if (r.kind === 'covered') {
    const spec = inner(known[r.field]);
    if (!ID.test(r.register)) out.push(`${at}.register must be the id of a register`);
    if (!['ref', 'text'].includes(spec.type) || (spec.type === 'ref' && spec.to !== r.register)) out.push(`${at}.field must hold ids of the register "${r.register}"`);
  }
  return out;
}

export function descriptionProblems(d, { acts = null } = {}) {
  if (!isObject(d)) return ['the description must be an object'];
  if (d.format !== FORMAT) return [`format must be "${FORMAT}"`];
  const out = unknownKeys(d, ROOT_KEYS).map((k) => `"${k}" is not a key of a description`);
  if (!ID.test(d.id ?? '')) out.push('id must be kebab-case');
  for (const k of ['title', 'purpose', 'boundary']) if (typeof d[k] !== 'string' || !d[k].trim()) out.push(`${k} must be a sentence`);
  if (!strings(d.requirements)) out.push('requirements must list the requirements it answers');
  if (d.exampleOn !== undefined && !isDate(d.exampleOn)) out.push('exampleOn must be a day as YYYY-MM-DD');
  if (d.regulated !== undefined && (!Array.isArray(d.regulated) || (acts && d.regulated.some((a) => !acts.includes(a))))) {
    out.push(`regulated must list ids of data/reserved-acts.json, got ${JSON.stringify(d.regulated)}`);
  }
  if (d.settings !== undefined && !isObject(d.settings)) return [...out, 'settings must be an object'];
  for (const [name, s] of Object.entries(d.settings ?? {})) {
    if (taken(name)) out.push(`settings.${name}: choose another name`);
    if (!isObject(s) || !KEY_PATH.test(s.key ?? '') || !SETTING_TYPES.includes(s.type) || !isFilled(s.ask) || unknownKeys(s, ['key', 'type', 'ask']).length) {
      out.push(`settings.${name} needs key (namespace.name), type (${SETTING_TYPES.join(', ')}) and ask, and nothing else`);
    }
  }
  if (!isObject(d.fields) || !Object.keys(d.fields).length) return [...out, 'fields must declare at least one field'];
  if (!Array.isArray(d.rules)) return [...out, 'rules must be a list'];
  if (!Array.isArray(d.example) || !d.example.length || !d.example.every(isObject)) out.push('example must hold at least one row, and each row is an object');
  for (const [name, spec] of Object.entries(d.fields)) {
    if (Object.hasOwn(BUILT_IN, name)) out.push(`fields.${name} is built in: do not declare it`);
    else if (!FIELD.test(name) || taken(name)) out.push(`fields.${name}: a field name is letters and digits, starting with a small letter, and not a word every object has`);
    out.push(...fieldProblems(`fields.${name}`, spec));
  }
  if (out.length) return out;
  const known = { ...BUILT_IN, ...d.fields };
  d.rules.forEach((r, i) => out.push(...ruleProblems(`rules[${i}]`, r, d, known)));
  const ids = d.rules.map((r) => r?.id);
  for (const id of new Set(ids.filter((x, i) => ids.indexOf(x) !== i))) out.push(`two rules have the id "${id}"`);
  return out;
}
