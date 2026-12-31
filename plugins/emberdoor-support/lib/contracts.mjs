// The shape of adr.v1 and change-impact.v1, as far as these checks rely on it. The schemas are the
// kernel's and a plugin cannot read them when installed alone; a test compares the field lists. The
// same file in emberdoor-sales and emberdoor-support.
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v.trim() !== '';
const isDay = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
const isList = (v, min = 0) => Array.isArray(v) && v.length >= min;

export const ADR = {
  fields: ['schema', 'producedBy', 'number', 'title', 'status', 'date', 'deciders', 'context', 'drivers', 'options', 'decision', 'consequences', 'supersedes'],
  required: ['schema', 'producedBy', 'number', 'title', 'status', 'date', 'context', 'options', 'decision'],
  status: ['proposed', 'accepted', 'rejected', 'deprecated', 'superseded'],
};
export const CHANGE_IMPACT = { required: ['schema', 'producedBy', 'id', 'change', 'departments'] };

const unknown = (v, fields) => Object.keys(v).filter((k) => !fields.includes(k)).map((k) => `unknown field ${k}`);
const absent = (v, required) => required.filter((k) => v[k] === undefined).map((k) => `no ${k}`);

export function adrProblems(v) {
  if (!isObject(v)) return ['not an object'];
  const out = [...absent(v, ADR.required), ...unknown(v, ADR.fields)];
  const wrong = (k, ok) => { if (v[k] !== undefined && !ok(v[k])) out.push(`${k} is not as adr.v1 asks`); };
  wrong('schema', (x) => x === 'adr.v1');
  for (const k of ['producedBy', 'context', 'decision']) wrong(k, (x) => typeof x === 'string');
  wrong('title', (x) => typeof x === 'string' && x.length <= 120);
  wrong('number', (x) => Number.isInteger(x) && x >= 1);
  wrong('status', (x) => ADR.status.includes(x));
  wrong('date', isDay);
  const texts = (x) => isList(x) && x.every((y) => typeof y === 'string');
  wrong('deciders', texts);
  wrong('drivers', texts);
  wrong('consequences', (x) => isObject(x) && Object.entries(x).every(([k, y]) => ['positive', 'negative', 'risks'].includes(k) && texts(y)));
  wrong('supersedes', (x) => x === null || Number.isInteger(x));
  wrong('options', (x) => isList(x, 2) && x.every((o) => isObject(o) && isText(o.name) && isList(o.pros) && isList(o.cons)));
  return out;
}

export function manifestProblems(v) {
  if (!isObject(v)) return ['not an object'];
  const out = [...absent(v, CHANGE_IMPACT.required), ...unknown(v, CHANGE_IMPACT.required)];
  if (v.schema !== undefined && v.schema !== 'change-impact.v1') out.push('schema is not change-impact.v1');
  if (v.change !== undefined && !(isText(v.change?.event) && isText(v.change?.summary))) out.push('change needs an event and a summary');
  const lists = (d) => isText(d?.department) && isList(d.artefacts, 1) && d.artefacts.every((a) => isText(a?.path));
  if (v.departments !== undefined && !(isList(v.departments, 1) && v.departments.every(lists))) out.push('each of departments needs a "department" and its "artefacts" with a path');
  return out;
}
