/**
 * A JSON Schema draft-04 validator for the keywords that the SARIF 2.1.0 schema uses (ROADMAP M96). It is a
 * tool of this repository: the kernel has its own, for its own contracts. A keyword that is not here throws,
 * so that a schema is never half read and called satisfied.
 */
const NOTES = new Set(['$schema', 'id', 'title', 'description', 'default', 'definitions']);
const KNOWN = new Set(['type', 'properties', 'additionalProperties', 'required', 'enum', 'items', 'minItems', 'uniqueItems', '$ref', 'minimum', 'maximum', 'pattern', 'format', 'anyOf', 'oneOf']);
const kind = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
const isType = (t, v) => (t === 'integer' ? Number.isInteger(v) : kind(v) === t);
const canon = (v) => JSON.stringify(v, (k, x) => (kind(x) === 'object' ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const FORMAT = {
  uri: (s) => /^[A-Za-z][A-Za-z0-9+.-]*:/.test(s) && FORMAT['uri-reference'](s),
  'uri-reference': (s) => /^(?:[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=]|%[0-9A-Fa-f]{2})*$/.test(s),
  'date-time': (s) => /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)$/i.test(s) && !Number.isNaN(Date.parse(s)),
};
function check(root, schema, value, at) {
  const out = []; const bad = (m) => out.push(`${at}: ${m}`);
  for (const k of Object.keys(schema)) if (!KNOWN.has(k) && !NOTES.has(k)) throw new Error(`schema keyword ${k} is not implemented`);
  if (schema.$ref) return check(root, schema.$ref.slice(2).split('/').reduce((o, k) => o[k], root), value, at);
  if (schema.type && ![schema.type].flat().some((t) => isType(t, value))) { bad(`is ${kind(value)}, not ${schema.type}`); return out; }
  if (schema.enum && !schema.enum.some((e) => canon(e) === canon(value))) bad(`${JSON.stringify(value)} is not one of ${JSON.stringify(schema.enum)}`);
  if (typeof value === 'number') { if (value < schema.minimum) bad('below minimum'); if (value > schema.maximum) bad('above maximum'); }
  if (typeof value === 'string') {
    if (schema.pattern && !new RegExp(schema.pattern, 'u').test(value)) bad('does not match the pattern');
    if (schema.format) { if (!FORMAT[schema.format]) throw new Error(`format ${schema.format}`); if (!FORMAT[schema.format](value)) bad(`${JSON.stringify(value)} is not a ${schema.format}`); }
  }
  if (Array.isArray(value)) {
    if (value.length < schema.minItems) bad('too few items');
    if (schema.uniqueItems && new Set(value.map(canon)).size !== value.length) bad('items repeat');
    if (schema.items) value.forEach((v, i) => out.push(...check(root, schema.items, v, `${at}/${i}`)));
  }
  if (kind(value) === 'object') {
    for (const r of schema.required ?? []) if (!Object.hasOwn(value, r)) bad(`${r} is missing`);
    for (const [k, v] of Object.entries(value)) {
      const s = Object.hasOwn(schema.properties ?? {}, k) ? schema.properties[k] : schema.additionalProperties;
      if (s === false) bad(`${k} is not allowed`); else if (kind(s) === 'object') out.push(...check(root, s, v, `${at}/${k}`));
    }
  }
  if (schema.anyOf && !schema.anyOf.some((s) => !check(root, s, value, at).length)) bad('no anyOf branch holds');
  if (schema.oneOf && schema.oneOf.filter((s) => !check(root, s, value, at).length).length !== 1) bad('oneOf does not hold exactly once');
  return out;
}

/** What is wrong with `value`, each with its place; an empty list when it satisfies `schema`. */
export const problems = (schema, value) => check(schema, schema, value, '#');
