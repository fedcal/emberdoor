/** Where a field of the form on the delivery file stands, and what is said of it. The fields are in delivery-fields.mjs. */
import { valueAt } from './at.mjs';
import { FORM, NEEDS, wordsOf } from './delivery-fields.mjs';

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

/** The whole name of a field, for where its group is not in sight: "Environment 2: Address". */
export function titleOf(t, name) {
  const place = placeOf(name);
  if (!place) return name;
  const { group, field, index } = place;
  if (!field) return t(`form.group.${group.id}`);
  const label = t(wordsOf(group, field).label);
  return index === null ? label : `${t(`form.item.${group.id}`, { number: index + 1 })}: ${label}`;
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

/** The platforms that the file names, each once. */
export const platformsIn = (draft) => [...new Set(FORM.filter(({ list }) => !list).flatMap(({ fields }) => fields.filter(({ known }) => known)).map(({ id }) => valueAt(draft, id)).filter(Boolean))];
