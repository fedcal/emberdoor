/**
 * Opens the delivery file as a form, and says what is wrong with what a person typed. What would be written is in
 * delivery-review.mjs.
 *
 *   openForm(text)   { state, problem, draft, errors, errorsMore, kept, keptMore, comments, strict }; `text` is null when there is no file
 *   checkForm(...)   the errors of a draft, `[{ field, code }]`
 *
 * Every value of a draft is a text. An item of a list has `from`, its place in the file, or null when it is new. A
 * file that the form cannot take whole is not opened in part, so that nothing is ever written over what was not read.
 */
import { replaceAt, valueAt } from './at.mjs';
import { emptyItem, FORM, fromFile, isCoveredIn, isOfKind, isSecretIn, listOf, NEEDS, problemOf } from './delivery-fields.mjs';
import { firstOf } from './first-of.mjs';
import { JsonProblem, linesOf, readText, valueOf } from './json-text.mjs';
import { plain } from './plain.mjs';
import { COVER, looksLikeToken, withoutTokens } from './secrets.mjs';

/** Names of what the form does not show, and credentials in it, that the page is given. The others are counted. */
const MOST_KEPT = 50;
const MOST_HIDDEN = 50;
export const FORMATS = Object.freeze({ file: 'tenant.v1', environments: 'environment.v1' });
/** A name from the file, as it may be shown. */
export const covered = (text) => plain(withoutTokens(String(text), COVER));

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
/** What is at a dotted name, or undefined when nothing is. */
export const inFile = (value, name) => name.split('.').reduce((part, key) => (isRecord(part) && Object.hasOwn(part, key) ? part[key] : undefined), value);
export const nameOf = (item, index) => covered(item?.id ?? item?.accountId ?? index + 1);

/** A problem of the whole file, at a place. */
class Unusable extends Error {
  constructor(code, field, state = 'unreadable', more = {}) { super(code); this.code = code; this.field = field; this.state = state; this.more = more; }
}

function needFormat(value, wanted, field) {
  if (value === undefined || value === wanted) return;
  const [kind] = wanted.split('.');
  throw new Unusable('schema', field, typeof value === 'string' && new RegExp(`^${kind}\\.v\\d+$`).test(value) ? 'newer' : 'unreadable');
}

/** Every container on the way to a field must be an object, and every field of its kind. */
function needShape(holder, fields, prefix = '') {
  for (const { id, kind } of fields) {
    const keys = id.split('.');
    keys.slice(0, -1).forEach((_, i) => {
      const name = keys.slice(0, i + 1).join('.');
      const part = inFile(holder, name);
      if (part !== undefined && !isRecord(part)) throw new Unusable('shape', `${prefix}${name}`);
    });
    const value = inFile(holder, id);
    if (value !== undefined && !isOfKind(kind, value)) throw new Unusable('shape', `${prefix}${id}`);
  }
}

/** More items than a delivery file may have are not read one by one, nor drawn: a page with thousands of fields stops. */
function needList(file, { id, fields, ordered, most }) {
  const [parent, inner] = id.split('.');
  if (inner && file[parent] !== undefined && !isRecord(file[parent])) throw new Unusable('shape', parent);
  const list = inFile(file, id);
  if (list === undefined) return;
  if (!Array.isArray(list)) throw new Unusable('shape', id);
  if (list.length > most) throw new Unusable('many', id, 'unreadable', { count: list.length, most });
  list.forEach((item, i) => {
    if (!isRecord(item)) throw new Unusable('shape', `${id}.${i}`);
    needShape(item, fields, `${id}.${i}.`);
    if (!ordered) return;
    if (item.order !== undefined && !Number.isInteger(item.order)) throw new Unusable('shape', `${id}.${i}.order`);
    needFormat(item.schema, FORMATS[id], `${id}.${i}.schema`);
  });
}

function needWhole(file) {
  if (!isRecord(file)) throw new Unusable('shape', '');
  needFormat(file.schema, FORMATS.file, 'schema');
  for (const group of FORM) { if (group.list) needList(file, group); else needShape(file, group.fields); }
}

/** The text of a field as it is shown. What may be a secret is not: the field is empty, and its error says why. */
function shown(holder, { id, kind }) {
  const value = inFile(holder, id);
  const text = value === undefined ? '' : fromFile(value);
  return isCoveredIn(kind, text) ? '' : text;
}

const put = (draft, name, value) => {
  const [first, ...rest] = name.split('.');
  return { ...draft, [first]: rest.length === 0 ? value : put(draft[first] ?? {}, rest.join('.'), value) };
};

/** The items of a list in the order in which a version goes through them, each with its place in the file. */
function itemsOf(file, { id, ordered }) {
  const items = (inFile(file, id) ?? []).map((item, from) => ({ item, from }));
  return ordered ? items.toSorted((a, b) => (a.item.order ?? 0) - (b.item.order ?? 0)) : items;
}

const draftOf = (file) => FORM.reduce((draft, group) => (group.list
  ? put(draft, group.id, itemsOf(file, group).map(({ item, from }) => ({ ...Object.fromEntries(group.fields.map((field) => [field.id, shown(item, field)])), from })))
  : group.fields.reduce((next, field) => put(next, field.id, shown(file, field)), draft)), {});

/** The names under `value` that no field shows, as `tracker.stateMap`. */
function unknownIn(value, fields, known, prefix) {
  const path = (key) => (prefix.inside ? `${prefix.inside}.${key}` : key);
  return Object.keys(value).flatMap((key) => {
    const name = path(key);
    if (known.includes(name) || fields.some(({ id }) => id === name)) return [];
    if (fields.some(({ id }) => id.startsWith(`${name}.`))) return isRecord(value[key]) ? unknownIn(value[key], fields, known, { ...prefix, inside: name }) : [];
    return [`${prefix.shown}${covered(name)}`];
  });
}

/** What the file has and the form does not show: `[{ group, from, name }]`. */
export function hiddenIn(file) {
  const known = new Set(['schema', ...FORM.flatMap(({ id, list, fields }) => (list ? [id] : fields.map((field) => field.id))).map((id) => id.split('.')[0])]);
  const own = Object.keys(file).filter((key) => !known.has(key)).map((key) => ({ group: null, from: null, name: covered(key) }));
  return [...own, ...FORM.flatMap((group) => {
    if (!group.list) {
      const [key] = group.fields[0].id.split('.');
      return isRecord(file[key]) ? unknownIn(file[key], group.fields, [], { shown: '', inside: key }).map((name) => ({ group: group.id, from: null, name })) : [];
    }
    const ours = group.ordered ? ['schema', 'order'] : [];
    return itemsOf(file, group).flatMap(({ item, from }) => unknownIn(item, group.fields, ours, { shown: `${group.id}.${nameOf(item, from)}.`, inside: '' }).map((name) => ({ group: group.id, from, name })));
  })];
}

/** Every field by its general place, as `environments.*.url`, and how many parts the longest one has. */
const FIELDS = new Set(FORM.flatMap(({ id, list, fields }) => fields.map((field) => (list ? `${id}.*.${field.id}` : field.id))));
const DEEPEST = Math.max(...[...FIELDS].map((place) => place.split('.').length));
const isField = (way) => way.length <= DEEPEST && FIELDS.has(way.map(({ key, isItem }) => (isItem ? '*' : key)).join('.'));

/**
 * Credentials where no field shows them, `{ errors, more }`: in a value, in a key, in a comment. They are not the form's to
 * take out. A place has a name only when it is given: a file can have thousands of them, each under many long names.
 */
export function hiddenSecrets({ root, comments }, text) {
  const errors = [];
  let more = 0;
  const lineOf = linesOf(text);
  const add = (way, line) => {
    if (errors.length < MOST_HIDDEN) errors.push({ field: plain(way.map(({ key }) => covered(key)).filter(Boolean).join('.')), code: 'hidden-secret', line: line() });
    else more += 1;
  };
  const walk = (node, way) => {
    if (node.type === 'value') { if (looksLikeToken(node.value) && !isField(way)) add(way, () => lineOf(node.start)); return; }
    const isItem = node.type === 'array';
    for (const { key, node: inner, start } of node.members) {
      const next = [...way, { key, isItem }];
      if (!isItem && looksLikeToken(key)) add(next, () => lineOf(start));
      walk(inner, next);
    }
  };
  walk(root, []);
  comments.filter((comment) => looksLikeToken(comment.text)).forEach(({ line }) => add([], () => line));
  return { errors, more };
}

/** What a page knows of a file that has no form. */
export const closedForm = (state, problem = null) => ({ state, problem, draft: null, errors: [], errorsMore: 0, kept: [], keptMore: 0, comments: 0, strict: true });

/** The line of a dotted place, or of the last part of it that is there. */
function lineAt(text, root, field) {
  let node = root;
  let start = root.start;
  for (const key of field.split('.')) {
    const member = node.members?.find((one) => String(one.key) === key);
    if (!member) break;
    ({ node, start } = member);
  }
  return text.slice(0, start).split('\n').length;
}

/** The file as this module reads it, or what is wrong with it. */
export function readForm(text) {
  if (text === null) return { state: 'absent', file: null };
  let read;
  try { read = readText(text); } catch (error) {
    if (!(error instanceof JsonProblem)) throw error;
    return { state: 'unreadable', problem: { code: error.code, line: error.line, field: null } };
  }
  const file = valueOf(read.root);
  try { needWhole(file); } catch (error) {
    if (!(error instanceof Unusable)) throw error;
    return { state: error.state, problem: { code: error.code, line: lineAt(text, read.root, error.field), field: error.field, ...error.more } };
  }
  return { state: 'found', file, read };
}

export function openForm(text) {
  const { state, problem, file, read } = readForm(text);
  if (state === 'absent') return { ...closedForm(state), draft: draftOf({}) };
  if (problem) return closedForm(state, problem);
  const draft = draftOf(file);
  const { first, more } = firstOf(hiddenIn(file), MOST_KEPT);
  const hidden = hiddenSecrets(read, text);
  return {
    state, problem: null, draft, errors: [...checkForm(draft, file), ...hidden.errors], errorsMore: hidden.more,
    kept: first.map(({ name }) => name), keptMore: more, comments: read.comments.length, strict: read.strict,
  };
}

/** The part of the file that a field of the draft came from. */
const holderOf = (file, group, item) => (group.list ? inFile(file ?? {}, group.id)?.[item.from] : file) ?? {};

/**
 * What is wrong with one field: with what was typed, or with what the file had already. A credential in the file is said
 * when it opens. Its field is empty, so writing takes it out, and there it is no error unless the field is required.
 */
function checkField(field, text, holder, writing) {
  const value = inFile(holder, field.id);
  const untouched = text === shown(holder, field);
  if (untouched && value !== undefined && isCoveredIn(field.kind, fromFile(value))) {
    if (writing && !field.required) return null;
    return isSecretIn(field.kind, fromFile(value)) ? 'secret' : 'covered';
  }
  return problemOf(field, text, !untouched);
}

function checkItems(group, items, file, writing) {
  const errors = [];
  const fail = (name, code) => { if (!errors.some(({ field }) => field === name)) errors.push({ field: name, code }); };
  const ids = new Set();
  let productions = 0;
  items.forEach((item, i) => {
    const holder = holderOf(file, group, item);
    for (const field of group.fields) {
      const code = checkField(field, item[field.id], holder, writing);
      if (code) fail(`${group.id}.${i}.${field.id}`, code);
    }
    if (item.id && ids.has(item.id)) fail(`${group.id}.${i}.id`, 'duplicate');
    ids.add(item.id);
    productions += group.ordered && item.role === 'production' ? 1 : 0;
    if (group.ordered && item.role === 'production' && productions > 1) fail(`${group.id}.${i}.role`, 'one-production');
    // What it needs besides is a list of commands, which the form does not show.
    if (item.stack === 'custom' && holder.verify === undefined) fail(`${group.id}.${i}.stack`, 'custom');
  });
  return errors;
}

/** `from` comes from the window: a place that is in the file, and each once. */
function placesAreGood(group, items, file) {
  const count = (inFile(file ?? {}, group.id) ?? []).length;
  const from = items.map((item) => item?.from).filter((place) => place !== null);
  return items.every(isRecord) && from.every((place) => Number.isInteger(place) && place >= 0 && place < count) && new Set(from).size === from.length;
}

function checkList(group, draft, file, writing) {
  const items = valueAt(draft, group.id);
  if (!Array.isArray(items) || !placesAreGood(group, items, file)) return [{ field: group.id, code: 'type' }];
  if (items.length < group.least) return [{ field: group.id, code: 'at-least-one' }];
  if (items.length > group.most) return [{ field: group.id, code: 'many' }];
  return checkItems(group, items, file, writing);
}

function checkGroup(group, draft, file, writing) {
  const errors = group.fields.flatMap((field) => {
    const code = checkField(field, valueAt(draft, field.id), file ?? {}, writing);
    return code ? [{ field: field.id, code }] : [];
  });
  const provider = group.fields.find(({ known }) => known);
  const without = provider && valueAt(draft, provider.id) === '' && group.fields.some(({ id }) => valueAt(draft, id) !== '');
  return without && !errors.some(({ field }) => field === provider.id) ? [{ field: provider.id, code: 'required' }, ...errors] : errors;
}

export const checkForm = (draft, file, { writing = false } = {}) => FORM.flatMap((group) => (group.list ? checkList : checkGroup)(group, draft, file, writing));

/** One place earlier. Only in a list with an order of its own: in the others the place means nothing, and is not written. */
export function moveItem(draft, list, index) {
  const items = valueAt(draft, list);
  if (!listOf(list)?.ordered || !(index > 0 && index < items.length)) return draft;
  return replaceAt(draft, list, items.with(index - 1, items[index]).with(index, items[index - 1]));
}
export const addItem = (draft, list) => replaceAt(draft, list, [...valueAt(draft, list), emptyItem(list)]);
export const removeItem = (draft, list, index) => replaceAt(draft, list, valueAt(draft, list).filter((_, i) => i !== index));

/**
 * What the file says for a platform: `{ written: [{ field, value }], missing: [field] }`, or null when the file does
 * not name it. `missing` is what the cycle needs of it. A value is as it was typed, mistakes included: who shows it asks
 * `mayBeRepeated` (form-places.mjs) first.
 */
export function writtenFor(platform, draft) {
  const groups = Object.keys(NEEDS).filter((id) => draft && valueAt(draft, `${id}.provider`) === platform);
  if (groups.length === 0) return null;
  const names = FORM.filter(({ id }) => groups.includes(id)).flatMap(({ fields }) => fields.filter(({ known }) => !known).map(({ id }) => id));
  return {
    written: names.map((field) => ({ field, value: valueAt(draft, field) })).filter(({ value }) => value !== ''),
    missing: groups.flatMap((id) => NEEDS[id][platform].map((name) => `${id}.${name}`)).filter((field) => valueAt(draft, field) === ''),
  };
}
