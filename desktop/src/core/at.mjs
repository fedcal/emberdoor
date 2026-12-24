/** A copy of `value` with the text at a dotted name replaced: `tools.jira.site`, `approvers.0.name`. */
export function replaceAt(value, name, text) {
  const [first, ...rest] = name.split('.');
  const next = rest.length === 0 ? text : replaceAt(value[first], rest.join('.'), text);
  return Array.isArray(value) ? value.with(Number(first), next) : { ...value, [first]: next };
}

/** The same where the way to the name may not be there yet: it is made, with an object for each part. */
export const putAt = (value, name, next) => {
  const [first, ...rest] = name.split('.');
  return { ...value, [first]: rest.length === 0 ? next : putAt(value?.[first] ?? {}, rest.join('.'), next) };
};

export const valueAt = (value, name) => name.split('.').reduce((part, key) => part?.[key], value) ?? '';
