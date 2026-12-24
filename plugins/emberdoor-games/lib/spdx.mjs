// Is this a licence expression made of identifiers that exist? The list is data/spdx.json.
import fs from 'node:fs';

const LIST = JSON.parse(fs.readFileSync(new URL('../data/spdx.json', import.meta.url), 'utf8'));
const lower = (names) => new Set(names.map((n) => n.toLowerCase()));
const LICENCES = lower(LIST.licences);
const EXCEPTIONS = lower(LIST.exceptions);
const OWN = /^(?:DocumentRef-[A-Za-z0-9.-]+:)?LicenseRef-[A-Za-z0-9.-]+$/;

/** The words of an expression, operators and brackets left out: [{ name, afterWith }]. */
const words = (expression) => {
  const parts = expression.replace(/[()]/g, ' ').trim().split(/\s+/);
  return parts.flatMap((name, i) => (/^(?:or|and|with)$/i.test(name) ? [] : [{ name, afterWith: /^with$/i.test(parts[i - 1] ?? '') }]));
};

/** The identifiers in a licence expression such as `GPL-3.0-or-later OR Apache-2.0`, in lower case. */
export const identifiers = (expression) => [expression, ...words(expression).map((w) => w.name)]
  .map((s) => s.trim().toLowerCase()).filter(Boolean);

export function isExpression(expression) {
  const found = words(expression);
  const alternate = expression.replace(/[()]/g, ' ').trim().split(/\s+/)
    .every((part, i) => /^(?:or|and|with)$/i.test(part) === (i % 2 === 1));
  return alternate && found.length > 0 && found.every(({ name, afterWith }) => (afterWith
    ? EXCEPTIONS.has(name.toLowerCase())
    : OWN.test(name) || LICENCES.has(name.toLowerCase().replace(/\+$/, ''))));
}
