/** Where a field of the form on the delivery file stands, and what is said of it. The fields are in delivery-fields.mjs. */
import { valueAt } from './at.mjs';
import { FORM, KINDS, NEEDS, platformsNamed, problemOf, wordsOf } from './delivery-fields.mjs';

/** The same as `placeOf`, from the list `group` on. */
function placeIn(group, [index, ...rest], owners = []) {
  if (index === undefined) return { group, field: null, index: null, owners };
  if (!/^\d+$/.test(index)) return null;
  const own = { group, index: Number(index) };
  const field = group.fields.find(({ id }) => id === rest.join('.'));
  if (field) return { ...own, field, owners };
  const inner = group.lists?.find(({ id }) => id === rest[0]);
  return inner ? placeIn(inner, rest.slice(1), [...owners, own]) : null;
}

/**
 * `{ group, field, index, owners }` for a dotted name, or null. `index` is null outside a list; `field` is null for a whole
 * list. `owners` are the items, `[{ group, index }]`, that a list inside another one is in.
 */
export function placeOf(name) {
  const [first, ...rest] = name.split('.');
  const list = FORM.find((group) => group.list && group.id === first);
  if (list) return placeIn(list, rest);
  const group = FORM.find((one) => !one.list && one.fields.some(({ id }) => id === name));
  return group ? { group, field: group.fields.find(({ id }) => id === name), index: null, owners: [] } : null;
}

/** The whole name of a field, for where its group is not in sight: "Environment 2: Address", "Tasks: Site", "Environment 2, Approver 1: Account". */
export function titleOf(t, name) {
  const place = placeOf(name);
  if (!place) return name;
  const { group, field, index, owners } = place;
  const item = (one) => t(`form.item.${one.group.id}`, { number: one.index + 1 });
  const owner = [...owners.map(item), index === null ? t(`form.group.${group.id}`) : item(place)].join(', ');
  return field ? `${owner}: ${t(wordsOf(group, field).label)}` : owner;
}

/**
 * The fields of a group that mean something now. Without a platform only the platform is asked. With one, a field that
 * other platforms need and this one does not is left out. What has a value is always there.
 */
export function fieldsInUse(group, draft) {
  const provider = group.fields.find(({ known }) => known);
  if (group.list || !provider) return group.fields;
  const chosen = valueAt(draft, provider.id);
  const needs = NEEDS[group.id] ?? {};
  const wanted = (id) => {
    const name = id.slice(group.id.length + 1);
    return chosen !== '' && (needs[chosen]?.includes(name) || !Object.values(needs).some((names) => names.includes(name)));
  };
  return group.fields.filter(({ id }) => id === provider.id || valueAt(draft, id) !== '' || wanted(id));
}

/** What can be wrong with one value by itself. Any other error is about more than one place, or about what the form does not show. */
const OF_ONE_VALUE = new Set([...Object.values(KINDS).map(({ code }) => code), 'required', 'secret', 'covered', 'characters', 'long', 'choice', 'type']);

/**
 * The errors that still stand. One about a single value goes as soon as that value is right; the others when all is looked
 * at again. An empty field with a credential error is one that the file fills with a credential: that stays too.
 */
export const standing = (errors, draft) => errors.filter(({ field: name, code }) => {
  const field = placeOf(name)?.field;
  if (!field || !OF_ONE_VALUE.has(code)) return true;
  const value = valueAt(draft, name) ?? '';
  // Asked only because of the field beside it, which is empty now too.
  if (field.with && value === '' && code === 'required' && valueAt(draft, `${name.slice(0, -field.id.length)}${field.with}`) === '') return false;
  return problemOf(field, value) !== null || (['required', 'secret', 'covered'].includes(code) && value.trim() === '');
});

/** Whether a value may be shown away from its field. What looks like a password, or is wrong in another way, is seen only there. */
export const mayBeRepeated = (name, value) => { const field = placeOf(name)?.field; return Boolean(field) && problemOf(field, value) === null; };

/** The platforms that the file names, each once. */
export const platformsIn = (draft) => [...new Set(platformsNamed(draft).map(({ provider }) => provider))];
