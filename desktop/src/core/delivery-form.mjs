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
import { putAt, replaceAt, valueAt } from './at.mjs';
import { emptyItem, FORM, fromFile, IMAGE, isCoveredIn, isOfKind, isSecretIn, KIND_AT, listOf, NEEDS, platformsNamed, problemOf } from './delivery-fields.mjs';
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
function needList(holder, { id, fields, ordered, most, lists = [] }, prefix = '') {
  const name = `${prefix}${id}`;
  const list = inFile(holder, id);
  if (list === undefined) return;
  if (!Array.isArray(list)) throw new Unusable('shape', name);
  if (list.length > most) throw new Unusable('many', name, 'unreadable', { count: list.length, most });
  list.forEach((item, i) => {
    const inside = `${name}.${i}.`;
    if (!isRecord(item)) throw new Unusable('shape', `${name}.${i}`);
    needShape(item, fields, inside);
    lists.forEach((inner) => needList(item, inner, inside));
    if (!ordered) return;
    if (item.order !== undefined && !Number.isInteger(item.order)) throw new Unusable('shape', `${inside}order`);
    needFormat(item.schema, FORMATS[id], `${inside}schema`);
  });
}

function needWhole(file) {
  if (!isRecord(file)) throw new Unusable('shape', '');
  // Read on the other pages; the form writes tenant.v1 only, and would not know what else to keep true.
  if (file.schema === 'tenant.v2') throw new Unusable('schema', 'schema', 'by-command');
  needFormat(file.schema, FORMATS.file, 'schema');
  for (const group of FORM) { if (group.list) needList(file, group); else needShape(file, group.fields); }
}

/** The text of a field as it is shown. What may be a secret is not: the field is empty, and its error says why. */
function shown(holder, { id, kind }) {
  const value = inFile(holder, id);
  const text = value === undefined ? '' : fromFile(value);
  return isCoveredIn(kind, text) ? '' : text;
}

/** The items of a list in the order in which a version goes through them, each with its place in the file. */
function itemsOf(holder, { id, ordered }) {
  const items = (inFile(holder, id) ?? []).map((item, from) => ({ item, from }));
  return ordered ? items.toSorted((a, b) => (a.item.order ?? 0) - (b.item.order ?? 0)) : items;
}

const withFields = (draft, holder, fields) => fields.reduce((next, field) => putAt(next, field.id, shown(holder, field)), draft);
const withList = (draft, holder, list) => ({
  ...draft,
  [list.id]: itemsOf(holder, list).map(({ item, from }) => (list.lists ?? []).reduce((next, inner) => withList(next, item, inner), withFields({ from }, item, list.fields))),
});
const draftOf = (file) => FORM.reduce((draft, group) => (group.list ? withList(draft, file, group) : withFields(draft, file, group.fields)), {});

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

/** The same in the items of a list, and in the lists that they have. `before` is the way there: by place, and by name. */
const hiddenItems = (holder, list, before = { at: '', name: '' }) => itemsOf(holder, list).flatMap(({ item, from }) => {
  const [at, shown] = [`${before.at}${list.id}.${from}`, `${before.name}${list.id}.${nameOf(item, from)}.`];
  const lists = list.lists ?? [];
  const ours = [...(list.ordered ? ['schema', 'order'] : []), ...lists.map(({ id }) => id)];
  const own = unknownIn(item, list.fields, ours, { shown, inside: '' }).map((name) => ({ at, name }));
  return [...own, ...lists.flatMap((inner) => hiddenItems(item, inner, { at: `${at}.`, name: shown }))];
});

/** What the file has and the form does not show: `[{ at, name }]`. `at` is the item or the group that has it, by its place in the file. */
export function hiddenIn(file) {
  const known = new Set(['schema', ...FORM.flatMap(({ id, list, fields }) => (list ? [id] : fields.map((field) => field.id))).map((id) => id.split('.')[0])]);
  const own = Object.keys(file).filter((key) => !known.has(key)).map((key) => ({ at: '', name: covered(key) }));
  return [...own, ...FORM.flatMap((group) => {
    if (group.list) return hiddenItems(file, group);
    const [key] = group.fields[0].id.split('.');
    return isRecord(file[key]) ? unknownIn(file[key], group.fields, [], { shown: '', inside: key }).map((name) => ({ at: key, name })) : [];
  })];
}

/** How many parts the longest place of a field has. */
const DEEPEST = Math.max(...[...KIND_AT.keys()].map((place) => place.split('.').length));
const isField = (way) => way.length <= DEEPEST && KIND_AT.has(way.map(({ key, isItem }) => (isItem ? '*' : key)).join('.'));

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

/** What is wrong with a field beside the others of its item, or null. */
function besideOthers({ id, with: other }, item, holder) {
  const value = valueAt(item, id);
  if (other && value === '' && valueAt(item, other) !== '') return 'required';
  if (id === 'artifact.name' && valueAt(item, 'artifact.kind') === 'container' && value !== '' && !IMAGE.test(value.trim())) return 'container';
  // What it needs besides is a list of commands, which the form does not show.
  return id === 'stack' && value === 'custom' && holder.verify === undefined ? 'custom' : null;
}

/** `before` are the items as the file has them, and `name` is the dotted name of the list. */
function checkItems(list, items, before, name, writing) {
  const errors = [];
  const fail = (field, code) => { if (!errors.some((one) => one.field === field)) errors.push({ field, code }); };
  const ids = new Set();
  let productions = 0;
  items.forEach((item, i) => {
    const holder = before[item.from] ?? {};
    for (const field of list.fields) {
      const code = checkField(field, valueAt(item, field.id), holder, writing) ?? besideOthers(field, item, holder);
      if (code) fail(`${name}.${i}.${field.id}`, code);
    }
    if (item.id && ids.has(item.id)) fail(`${name}.${i}.id`, 'duplicate');
    ids.add(item.id);
    productions += list.ordered && item.role === 'production' ? 1 : 0;
    if (list.ordered && item.role === 'production' && productions > 1) fail(`${name}.${i}.role`, 'one-production');
    for (const inner of list.lists ?? []) errors.push(...checkList(inner, item, holder, writing, `${name}.${i}.`));
  });
  return errors;
}

/** `from` comes from the window: a place that is in the file, and each once. */
function placesAreGood(items, { length }) {
  const from = items.map((item) => item?.from).filter((place) => place !== null);
  return items.every(isRecord) && from.every((place) => Number.isInteger(place) && place >= 0 && place < length) && new Set(from).size === from.length;
}

function checkList(list, draft, file, writing, prefix = '') {
  const name = `${prefix}${list.id}`;
  const items = valueAt(draft, list.id);
  const before = inFile(file ?? {}, list.id) ?? [];
  if (!Array.isArray(items) || !placesAreGood(items, before)) return [{ field: name, code: 'type' }];
  if (items.length < list.least) return [{ field: name, code: 'at-least-one' }];
  if (items.length > list.most) return [{ field: name, code: 'many' }];
  return checkItems(list, items, before, name, writing);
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
  const named = draft ? platformsNamed(draft).filter(({ provider }) => provider === platform) : [];
  if (named.length === 0) return null;
  const names = named.flatMap(({ group, at }) => group.fields.filter(({ known }) => !known).map(({ id }) => (group.list ? `${at}.${id}` : id)));
  return {
    written: names.map((field) => ({ field, value: valueAt(draft, field) })).filter(({ value }) => value !== ''),
    missing: named.flatMap(({ group, at }) => (NEEDS[group.id][platform] ?? []).map((name) => `${at}.${name}`)).filter((field) => valueAt(draft, field) === ''),
  };
}
