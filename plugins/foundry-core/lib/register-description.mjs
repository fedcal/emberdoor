/**
 * What a register description (register.1) may say. Node standard library only.
 *
 *   descriptionProblems(d, { acts })   every reason the description cannot be used, as sentences.
 *
 * A description is data shipped by a plugin in registers/<id>.json. It is refused whole when it is
 * wrong: a rule that silently did nothing would make a clean result mean less than it says.
 */

import { COMPARISONS, TYPE_NAMES, isDate, isFilled, isObject } from './register-values.mjs';

export const FORMAT = 'register.1';
export const ID = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const FIELD = /^[a-z][A-Za-z0-9]*$/;
const KEY_PATH = /^[a-z][A-Za-z0-9]*(\.[A-Za-z][A-Za-z0-9]*)+$/;
/** Fields every register has without declaring them. */
export const BUILT_IN = Object.freeze({
  id: { type: 'text', about: 'A short name for this row, different from every other.', required: true },
  notes: { type: 'text', about: 'Anything a reader should know.' },
});
const SETTING_TYPES = ['number', 'text', 'list'];
const ROOT_KEYS = ['format', 'id', 'title', 'purpose', 'boundary', 'requirements', 'regulated', 'settings', 'fields', 'rules', 'example', 'exampleOn'];
// States are read as facts, so a word that sounds like a ruling is refused (REQ-CONS-IND-008).
const VERDICT = /^(non-?)?(compliant|certified|approved|safe|legal|lawful|conformant|audited)$/i;
const TYPE_KEYS = {
  text: ['pattern'], number: ['min', 'max', 'whole'], date: ['notFuture'], time: ['notFuture'],
  choice: ['values'], ref: ['to'], list: ['of', 'min', 'max'],
};
/** For each rule kind: the keys it needs, then the keys it may have. */
export const RULE_KEYS = Object.freeze({
  need: [['when', 'fields'], []],
  forbid: [['when'], []],
  due: [['field'], ['when']],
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
  for (const k of ['required', 'whole', 'notFuture']) if (spec[k] !== undefined && typeof spec[k] !== 'boolean') out.push(`${at}.${k} must be true or false`);
  for (const k of ['min', 'max']) if (spec[k] !== undefined && typeof spec[k] !== 'number') out.push(`${at}.${k} must be a number`);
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
    try { new RegExp(`^(?:${spec.pattern})$`, 'u'); } catch (e) { out.push(`${at}.pattern does not compile: ${e.message}`); }
  }
  return out;
}

function conditionProblems(at, when, known) {
  if (!isObject(when) || !Object.keys(when).length) return [`${at} must be an object naming at least one field`];
  const out = [];
  for (const [field, want] of Object.entries(when)) {
    if (known && !known[field]) { out.push(`${at} names the field "${field}", which is not declared`); continue; }
    const scalar = (v) => ['string', 'number', 'boolean'].includes(typeof v);
    const list = (v) => Array.isArray(v) && v.length > 0 && v.every(scalar);
    const [op, ...more] = isObject(want) ? Object.keys(want) : [];
    const ok = isObject(want)
      ? !more.length && ((op === 'not' && (scalar(want.not) || list(want.not))) || (['filled', 'past'].includes(op) && typeof want[op] === 'boolean'))
      : scalar(want) || list(want);
    if (!ok) { out.push(`${at}.${field} is not a condition`); continue; }
    const spec = known?.[field];
    if (op === 'past' && spec && !['date', 'time'].includes(spec.type)) out.push(`${at}.${field}: past needs a date`);
    if (spec?.type === 'choice' && op !== 'filled') {
      for (const v of [].concat(isObject(want) ? want.not : want)) if (!spec.values.includes(v)) out.push(`${at}.${field} waits for "${v}", which is not one of its values`);
    }
  }
  return out;
}

function operandProblems(at, v, d, { field = false, types }) {
  if (!isObject(v)) return types.includes(Array.isArray(v) ? 'list' : typeof v) ? [] : [`${at} has the wrong form`];
  const [k, ...more] = Object.keys(v);
  if (!more.length && k === 'setting') return d.settings?.[v.setting] ? [] : [`${at} names the setting "${v.setting}", which is not declared`];
  if (field && !more.length && k === 'field') return d.fields[v.field] ? [] : [`${at} names the field "${v.field}", which is not declared`];
  return [`${at} must be a value${field ? ', { "field": ... }' : ''} or { "setting": ... }`];
}

function ruleProblems(at, r, d, known) {
  if (!isObject(r) || !Object.hasOwn(RULE_KEYS, r.kind)) return [`${at}.kind must be one of ${Object.keys(RULE_KEYS).join(', ')}`];
  const [need, may] = RULE_KEYS[r.kind];
  const out = need.filter((k) => r[k] === undefined).map((k) => `${at} needs "${k}"`);
  const extra = unknownKeys(r, ['id', 'kind', 'why', ...need, ...may]);
  if (extra.length) out.push(`${at} does not take ${extra.join(', ')} for kind ${r.kind}`);
  if (!ID.test(r.id ?? '')) out.push(`${at}.id must be kebab-case`);
  if (!isFilled(r.why)) out.push(`${at}.why must be the sentence the person reads`);
  if (out.length) return out;
  for (const k of ['fields', 'by']) {
    if (r[k] === undefined) continue;
    if (!strings(r[k])) out.push(`${at}.${k} must list fields`);
    else for (const f of r[k]) if (!known[f]) out.push(`${at}.${k} names the field "${f}", which is not declared`);
  }
  if (r.field !== undefined && !known[r.field]) out.push(`${at}.field names "${r.field}", which is not declared`);
  if (r.when !== undefined) out.push(...conditionProblems(`${at}.when`, r.when, r.kind === 'covered' ? null : known));
  if (['due', 'age'].includes(r.kind) && known[r.field] && !['date', 'time'].includes(known[r.field].type)) out.push(`${at}.field must be a date or a time`);
  if (r.kind === 'age') {
    if (!['days', 'hours'].includes(r.unit)) out.push(`${at}.unit must be days or hours`);
    if (r.unit === 'hours' && known[r.field]?.type === 'date') out.push(`${at} counts hours, so its field must be a time`);
    out.push(...operandProblems(`${at}.max`, r.max, d, { types: ['number'] }));
  }
  if (r.kind === 'compare' || r.kind === 'total') {
    if (!COMPARISONS.includes(r.is)) out.push(`${at}.is must be one of ${COMPARISONS.join(', ')}`);
    out.push(...operandProblems(`${at}.than`, r.than, d, { field: r.kind === 'compare', types: r.kind === 'compare' ? ['number', 'string'] : ['number'] }));
  }
  if (r.kind === 'total' && known[r.field]?.type !== 'number') out.push(`${at}.field must be a number`);
  if (r.kind === 'count') {
    if (r.min === undefined && r.max === undefined) out.push(`${at} needs min or max`);
    for (const k of ['min', 'max']) if (r[k] !== undefined) out.push(...operandProblems(`${at}.${k}`, r[k], d, { types: ['number'] }));
  }
  if (r.kind === 'files') out.push(...operandProblems(`${at}.match`, r.match, d, { types: ['list'] }));
  if (r.kind === 'covered' && !ID.test(r.register)) out.push(`${at}.register must be the id of a register`);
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
    if (!isObject(s) || !KEY_PATH.test(s.key ?? '') || !SETTING_TYPES.includes(s.type) || !isFilled(s.ask) || unknownKeys(s, ['key', 'type', 'ask']).length) {
      out.push(`settings.${name} needs key (namespace.name), type (${SETTING_TYPES.join(', ')}) and ask, and nothing else`);
    }
  }
  if (!isObject(d.fields) || !Object.keys(d.fields).length) return [...out, 'fields must declare at least one field'];
  if (!Array.isArray(d.rules)) return [...out, 'rules must be a list'];
  if (!Array.isArray(d.example) || !d.example.length) out.push('example must hold at least one row');
  for (const [name, spec] of Object.entries(d.fields)) {
    if (Object.hasOwn(BUILT_IN, name)) out.push(`fields.${name} is built in: do not declare it`);
    else if (!FIELD.test(name)) out.push(`fields.${name}: a field name is letters and digits, starting with a small letter`);
    out.push(...fieldProblems(`fields.${name}`, spec));
  }
  if (out.length) return out;
  const known = { ...BUILT_IN, ...d.fields };
  d.rules.forEach((r, i) => out.push(...ruleProblems(`rules[${i}]`, r, d, known)));
  const ids = d.rules.map((r) => r?.id);
  for (const id of new Set(ids.filter((x, i) => ids.indexOf(x) !== i))) out.push(`two rules have the id "${id}"`);
  return out;
}
