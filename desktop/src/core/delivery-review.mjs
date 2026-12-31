/**
 * What would be written from a form, and the difference a person sees first.
 *
 *   reviewOf(text, draft)   { errors, errorsMore } when something is wrong, with how many more there are, or
 *                           { errors: [], next, places, review }; `next` is the whole new text, `review` null when nothing changes,
 *                           and `places` the names of what changes, as `environments.live.url`
 *
 * A review is { creates, added, removed, lines, lost }. `lost` names what goes away without being a field that a person
 * emptied: `[{ kind: 'field' | 'comment' | 'secret', name }]`. A credential is never in it, nor in the lines.
 */
import { putAt, valueAt } from './at.mjs';
import { coveredComment, coveredText } from './covered-text.mjs';
import { PRODUCT } from './identity.mjs';
import { FORM, fromFile, isCoveredIn, toFile } from './delivery-fields.mjs';
import { checkForm, covered, FORMATS, hiddenIn, hiddenSecrets, inFile, nameOf, readForm } from './delivery-form.mjs';
import { readText, removeAt, setAt, valueOf, withoutComments } from './json-text.mjs';
import { changesIn } from './line-changes.mjs';

/** A file the app makes says what it is. The contract gives `extra` to what it has no field for: nothing acts on it. */
export const DRAFT_MARK = `A draft written by the ${PRODUCT.name} app. The format of this file can still change.`;

const isEmpty = (value) => typeof value === 'object' && value !== null && Object.keys(value).length === 0;

/** The same edits on the plain value, to check afterwards that the text says exactly this. */
function applied(value, { path: [key, ...rest], value: next }) {
  const copy = Array.isArray(value) ? [...value] : { ...value };
  if (rest.length > 0) copy[key] = applied(copy[key] ?? (typeof rest[0] === 'number' ? [] : {}), { path: rest, value: next });
  else if (next !== undefined) copy[key] = next;
  else if (Array.isArray(copy)) copy.splice(key, 1);
  else delete copy[key];
  return copy;
}

/** A place as a person reads it, with the items of a list by their id: as they were in the file, or as the new one has it. */
function placeName(file, { path, value }) {
  let part = file;
  return path.map((key, i) => {
    part = i === path.length - 1 && typeof key === 'number' && typeof value === 'object' ? value : part?.[key];
    return typeof key === 'number' ? nameOf(part, key) : covered(key);
  }).join('.');
}
const placesIn = (file, edits) => [...new Set(edits.map((edit) => placeName(file, edit)))];

/** Collects the edits, and keeps the value as it is after each. */
function editor(file) {
  const edits = [];
  let now = file;
  const push = (path, value) => { const edit = { path, value }; edits.push(edit); now = applied(now, edit); };
  const at = (path) => path.reduce((part, key) => part?.[key], now);
  return {
    edits, at, value: () => now,
    set(path, value) { if (at(path) !== value) push(path, value); },
    /** Takes a value out, and with it a container that has nothing left. */
    remove(path) {
      if (at(path) === undefined) return;
      push(path, undefined);
      if (path.length > 1 && isEmpty(at(path.slice(0, -1)))) this.remove(path.slice(0, -1));
    },
  };
}

/** One field: its new value, or its key taken out. What a person left as it was shown stays as it was written, spaces included. */
function editField(edit, field, text, before, path) {
  const value = inFile(before, field.id);
  const place = [...path, ...field.id.split('.')];
  if (value !== undefined && fromFile(value) === text) return;
  if (text.trim() === '') edit.remove(place);
  else edit.set(place, toFile(field.kind, text.trim()));
}

function editGroup(edit, group, draft, file) {
  const [key] = group.fields[0].id.split('.');
  // Without its platform a group says nothing, so it goes whole; what it had besides is named as lost.
  const goes = group.fields.some(({ known }) => known) && group.fields.every(({ id }) => valueAt(draft, id).trim() === '') && group.fields.some(({ id }) => inFile(file, id) !== undefined);
  if (goes) { edit.remove([key]); return [key]; }
  group.fields.forEach((field) => editField(edit, field, valueAt(draft, field.id), file, []));
  return [];
}

/** The place of each item among the versions: as it was while it still goes up, else 1, 2, 3. */
function ordersOf(items, before) {
  const most = 99;
  const orders = items.reduce((list, { from }) => [...list, from === null ? (list.at(-1) ?? 0) + 1 : before[from].order ?? 0], []);
  return orders.every((order, i) => order > (orders[i - 1] ?? 0) && order <= most) ? orders : items.map((_, i) => i + 1);
}

function newItem({ id: name, fields, ordered, lists = [] }, item, order) {
  const own = fields.reduce((next, { id, kind }) => {
    const text = valueAt(item, id).trim();
    const filled = text === '' ? next : putAt(next, id, toFile(kind, text));
    return ordered && id === 'role' ? { ...filled, order } : filled;
  }, ordered ? { schema: FORMATS[name] } : {});
  return lists.reduce((next, inner) => (item[inner.id].length === 0 ? next : { ...next, [inner.id]: item[inner.id].map((one) => newItem(inner, one)) }), own);
}

/**
 * What an item has first, by its place in the file, then removals from the last one, then new items: no place moves before
 * it is used. It answers the places in the file of what goes away, as `environments.1` or `environments.0.approvers.2`.
 */
function editList(edit, list, draft, file, way = []) {
  const path = [...way, list.id];
  const before = inFile(file, list.id) ?? [];
  const items = valueAt(draft, list.id);
  const orders = list.ordered ? ordersOf(items, before) : [];
  const inside = items.flatMap((item, i) => {
    if (item.from === null) return [];
    const [at, holder] = [[...path, item.from], before[item.from]];
    list.fields.forEach((field) => editField(edit, field, valueAt(item, field.id), holder, at));
    if (list.ordered) { edit.set([...at, 'schema'], FORMATS[list.id]); edit.set([...at, 'order'], orders[i]); }
    return (list.lists ?? []).flatMap((inner) => editList(edit, inner, item, holder, at));
  });
  const gone = before.map((_, from) => from).filter((from) => !items.some((item) => item.from === from));
  // A list that is emptied goes away with its key, unless the contract wants the key.
  if (items.length > 0) gone.toReversed().forEach((from) => edit.remove([...path, from]));
  else if (list.always && (gone.length > 0 || edit.at(path) === undefined)) edit.set(path, []);
  else if (gone.length > 0) edit.remove(path);
  items.forEach((item, i) => { if (item.from === null) edit.set([...path, (edit.at(path) ?? []).length], newItem(list, item, orders[i])); });
  return [...inside, ...gone.map((from) => [...path, from].join('.'))];
}

/** Every credential that is in a field of the file: `{ name, value, kind }`. */
function secretsIn(file, groups = FORM, before = '') {
  return groups.flatMap((group) => {
    const holders = group.list ? (inFile(file, group.id) ?? []).map((item, i) => ({ holder: item, prefix: `${before}${group.id}.${nameOf(item, i)}.` })) : [{ holder: file, prefix: before }];
    return holders.flatMap(({ holder, prefix }) => [...group.fields
      .map((field) => ({ name: `${prefix}${field.id}`, value: inFile(holder, field.id), kind: field.kind }))
      .filter(({ value, kind }) => typeof value === 'string' && isCoveredIn(kind, value)), ...secretsIn(holder, group.lists ?? [], prefix)]);
  });
}

/** Comments that were there and are not any more, with the same one counted as often as it was written. */
function commentsLost(before, after) {
  const left = new Map();
  for (const { text } of after) left.set(text, (left.get(text) ?? 0) + 1);
  return before.filter(({ text }) => { const count = left.get(text) ?? 0; left.set(text, count - 1); return count <= 0; });
}

/** The edits, what they take with them, and the new text; the text is read again and must say what was meant. */
function change(text, file, draft) {
  const edit = editor(file);
  edit.set(['schema'], FORMATS.file);
  const gone = new Set(FORM.flatMap((group) => (group.list ? editList : editGroup)(edit, group, draft, file)));
  // A place goes with any that it is in. Asked by its own few parts: a file can have thousands of names, and of places that go.
  const lost = hiddenIn(file).filter(({ at }) => at.split('.').some((_, i, keys) => gone.has(keys.slice(0, i + 1).join('.'))));
  const edited = edit.edits.reduce((rest, { path, value }) => (value === undefined ? removeAt(rest, path) : setAt(rest, path, value)), text);
  const next = draft.dropComments === true ? withoutComments(edited).text : edited;
  if (!isSame(valueOf(readText(next).root), edit.value())) throw new Error('The new text does not say what the form says. Nothing was written.');
  return { next, places: placesIn(file, edit.edits), lost: lost.map(({ name }) => ({ kind: 'field', name })) };
}

function isSame(a, b) {
  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) return Object.is(a, b);
  const [left, right] = [Object.keys(a), Object.keys(b)];
  return Array.isArray(a) === Array.isArray(b) && left.length === right.length && left.every((key) => Object.hasOwn(b, key) && isSame(a[key], b[key]));
}

function newFile(draft) {
  const edit = editor({ schema: FORMATS.file });
  for (const group of FORM) (group.list ? editList : editGroup)(edit, group, draft, {});
  return { next: `${JSON.stringify({ ...edit.value(), extra: { draft: DRAFT_MARK } }, null, 2)}\n`, places: placesIn({}, edit.edits) };
}

export function reviewOf(text, draft) {
  const { state, file, read } = readForm(text);
  if (state !== 'found' && state !== 'absent') throw new Error('This file is not open: nothing can be written over it.');
  const hidden = read ? hiddenSecrets(read, text) : { errors: [], more: 0 };
  const errors = [...checkForm(draft, file, { writing: true }), ...hidden.errors];
  if (errors.length > 0) return { errors, errorsMore: hidden.more };
  if (state === 'absent') {
    const { next, places } = newFile(draft);
    return { errors, next, places, review: { creates: true, ...changesIn('', next), lost: [] } };
  }
  const { next, places, lost } = change(text, file, draft);
  if (next === text) return { errors, next, places, review: null };
  const secrets = secretsIn(file);
  const comments = commentsLost(read.comments, readText(next).comments).map((comment) => ({ kind: 'comment', name: covered(coveredComment(comment.text)) }));
  return { errors, next, places, review: { creates: false, ...changesIn(coveredText(text), coveredText(next)), lost: [...lost, ...secrets.map(({ name }) => ({ kind: 'secret', name })), ...comments] } };
}
