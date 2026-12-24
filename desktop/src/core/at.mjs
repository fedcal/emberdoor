/** A copy of `value` with the text at a dotted name replaced: `tools.jira.site`, `approvers.0.name`. */
export function replaceAt(value, name, text) {
  const [first, ...rest] = name.split('.');
  const next = rest.length === 0 ? text : replaceAt(value[first], rest.join('.'), text);
  return Array.isArray(value) ? value.with(Number(first), next) : { ...value, [first]: next };
}

export const valueAt = (value, name) => name.split('.').reduce((part, key) => part?.[key], value) ?? '';
