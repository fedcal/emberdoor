/**
 * Does a saved plan or export of a cloud declare something its owner forbids?
 *
 *   resourcesOf(doc)                 { resources: [{ address, type, values, unknown }], kind } or { error }
 *   readCondition(text)              { path, op, value } or { error }
 *   judgeResource(resource, rule)    'match' | 'no' | 'unknown'
 *
 * Two forms are read: the JSON of "terraform show -json" (format version 1, https://developer.hashicorp.com/terraform/internals/json-format,
 * read on 2026-12-31), and an export whose top level holds lists, as the command lines of the providers print.
 * No value of a resource is ever printed: a plan can hold secrets.
 */
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function ofModule(module, unknown) {
  const own = (module?.resources ?? []).map((r) => ({ address: String(r.address), type: String(r.type), values: r.values ?? {}, unknown: unknown.get(r.address) ?? {} }));
  return [...own, ...(module?.child_modules ?? []).flatMap((m) => ofModule(m, unknown))];
}
const nameOf = (o) => Object.entries(o).find(([k, v]) => /^(arn|id|name|.*(Id|Name|Arn))$/.test(k) && typeof v === 'string')?.[1];

export function resourcesOf(doc) {
  if (!isObject(doc)) return { error: 'it is neither a saved plan nor an export with lists at its top level' };
  if (doc.format_version !== undefined) {
    if (!/^1\.\d+$/.test(String(doc.format_version))) return { error: `format version ${doc.format_version} is not known here` };
    if (doc.errored === true) return { error: 'the plan ended with an error, so it is not whole' };
    const root = doc.planned_values?.root_module ?? doc.values?.root_module;
    if (!root) return { error: 'it holds no planned values' };
    const unknown = new Map((doc.resource_changes ?? []).map((c) => [c.address, c.change?.after_unknown ?? {}]));
    return { kind: 'plan', resources: ofModule(root, unknown) };
  }
  // A list cut into pages is a part, and a clean answer about a part reads as one about the whole.
  if (doc.NextToken || doc.nextToken || doc.nextLink || doc.nextPageToken) return { error: 'it is one page of a longer list: save all pages' };
  const lists = Object.entries(doc).filter(([, v]) => Array.isArray(v) && v.length && v.every(isObject));
  if (!lists.length) return { error: 'it holds no list of resources' };
  return { kind: 'export', resources: lists.flatMap(([type, list]) => list.map((o, i) => ({ address: `${type}[${i}]${nameOf(o) ? ` ${nameOf(o)}` : ''}`, type, values: o, unknown: {} }))) };
}

const WORDS = ['is', 'is-not', 'has', 'at-most', 'at-least', 'absent', 'present'];
export function readCondition(text) {
  const [, path, op, rest] = /^(\S+)\s+(\S+)(?:\s+(.+))?$/.exec(String(text).trim()) ?? [];
  if (!path || !WORDS.includes(op)) return { error: `${JSON.stringify(text)} is not a path, a word (${WORDS.join(', ')}) and a value` };
  if (['absent', 'present'].includes(op) !== (rest === undefined)) return { error: `${JSON.stringify(text)}: ${op} takes ${rest === undefined ? 'a value' : 'no value'}` };
  let value = rest;
  try { value = JSON.parse(rest); } catch { /* a word */ }
  if (/^at-/.test(op) && typeof value !== 'number') return { error: `${JSON.stringify(text)}: ${op} needs a number` };
  return { path: path.split('.'), op, value };
}

/** Every [value, unknown] at a path. Lists on the way are entered; what the plan knows only later comes back as unknown. */
function at(value, unknown, path) {
  if (unknown === true) return [{ unknown: true }];
  if (!path.length) return [{ value, unknown: false }];
  if (Array.isArray(value) || Array.isArray(unknown)) {
    const n = Math.max(value?.length ?? 0, unknown?.length ?? 0);
    return Array.from({ length: n }, (_, i) => at(value?.[i], unknown?.[i], path)).flat();
  }
  return at(isObject(value) ? value[path[0]] : undefined, isObject(unknown) ? unknown[path[0]] : undefined, path.slice(1));
}
const empty = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);
const equal = (a, b) => a === b || (!isObject(a) && !Array.isArray(a) && a !== undefined && a !== null && String(a) === String(b));

function holds({ path, op, value }, block) {
  const found = at(block.value, block.unknown, path);
  const known = found.filter((f) => !f.unknown).map((f) => f.value);
  const yes = {
    is: () => known.some((v) => equal(v, value)), has: () => known.some((v) => (Array.isArray(v) ? v.some((x) => equal(x, value)) : equal(v, value))),
    'is-not': () => (found.length ? known.some((v) => !equal(v, value)) : true),
    'at-most': () => known.some((v) => Number.isFinite(Number(v ?? NaN)) && Number(v) <= value), 'at-least': () => known.some((v) => Number.isFinite(Number(v ?? NaN)) && Number(v) >= value),
    present: () => known.some((v) => !empty(v)), absent: () => found.length === known.length && known.every(empty),
  }[op]();
  if (yes) return 'match';
  // "Known after apply" may turn out to be the forbidden value. Part of a list may be unknown too.
  return found.some((f) => f.unknown) || known.some((v) => Array.isArray(v)) && hasUnknown(block.unknown, path) ? 'unknown' : 'no';
}
const hasUnknown = (unknown, path) => { const u = path.reduce((o, k) => (isObject(o) ? o[k] : Array.isArray(o) ? o.map((x) => x?.[k]) : undefined), unknown); return JSON.stringify(u ?? null).includes('true'); };

export function judgeResource(resource, { within = null, conditions }) {
  const blocks = within === null ? [{ value: resource.values, unknown: resource.unknown }]
    : at(resource.values, resource.unknown, within.split('.')).flatMap((b) => (Array.isArray(b.value) ? b.value.map((v, i) => ({ value: v, unknown: unknownAt(resource.unknown, within, i) })) : [{ value: b.value, unknown: b.unknown === true ? true : unknownAt(resource.unknown, within, 0) }]));
  const results = blocks.filter((b) => b.unknown === true || !empty(b.value)).map((b) => {
    const each = conditions.map((c) => holds(c, b));
    return each.includes('no') ? 'no' : each.includes('unknown') ? 'unknown' : 'match';
  });
  return results.includes('match') ? 'match' : results.includes('unknown') ? 'unknown' : 'no';
}
const unknownAt = (unknown, within, i) => { const u = within.split('.').reduce((o, k) => (isObject(o) ? o[k] : undefined), unknown); return u === true ? true : (Array.isArray(u) ? u[i] : u) ?? {}; };
