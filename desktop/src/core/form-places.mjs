/** Where a field of the form on the delivery file stands, and what is said of it. The fields are in delivery-fields.mjs. */
import { valueAt } from './at.mjs';
import { FORM, KINDS, NEEDS, problemOf, wordsOf } from './delivery-fields.mjs';

const itemName = /^(\d+)\.(.+)$/;

/** `{ group, field, index }` for a dotted name, or null. `index` is null outside a list; `field` is null for a whole list. */
export function placeOf(name) {
  for (const group of FORM) {
    if (group.list && name === group.id) return { group, field: null, index: null };
    const [, index, id] = (group.list && name.startsWith(`${group.id}.`) && itemName.exec(name.slice(group.id.length + 1))) || [null, null, name];
    const field = group.list && index === null ? undefined : group.fields.find((one) => one.id === id);
    if (field) return { group, field, index: index === null ? null : Number(index) };
  }
  return null;
}

/** The whole name of a field, for where its group is not in sight: "Environment 2: Address", "Tasks: Site". */
export function titleOf(t, name) {
  const place = placeOf(name);
  if (!place) return name;
  const { group, field, index } = place;
  const owner = index === null ? t(`form.group.${group.id}`) : t(`form.item.${group.id}`, { number: index + 1 });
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
  return problemOf(field, value) !== null || (['required', 'secret', 'covered'].includes(code) && value.trim() === '');
});

/** Whether a value may be shown away from its field. What looks like a password, or is wrong in another way, is seen only there. */
export const mayBeRepeated = (name, value) => { const field = placeOf(name)?.field; return Boolean(field) && problemOf(field, value) === null; };

/** The platforms that the file names, each once. */
export const platformsIn = (draft) => [...new Set(FORM.filter(({ list }) => !list).flatMap(({ fields }) => fields.filter(({ known }) => known)).map(({ id }) => valueAt(draft, id)).filter(Boolean))];
