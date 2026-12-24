/**
 * The text of a delivery file as it may be shown, with every value covered that may be a credential. It covers by the
 * place where a value is and not by what it says, so an escape in it changes nothing. The lines stay the same lines.
 *
 * What a field shows follows the rule of the field. For what no field shows, and for comments, this is a help and not a
 * guarantee: it knows the shapes of credentials, and the names that people give them.
 */
import { FORM, isCoveredIn } from './delivery-fields.mjs';
import { readText } from './json-text.mjs';
import { COVER, isNamedSecret, saysSecret, withoutTokens } from './secrets.mjs';

const KIND_AT = new Map(FORM.flatMap(({ id, list, fields }) => fields.map((field) => [list ? `${id}.*.${field.id}` : field.id, field.kind])));

/** The values under `node` to cover, `{ start, end, text }`. `name` is its place, with `*` for each item of a list. */
function valuesIn(node, name, named) {
  if (node.type !== 'value') return node.members.flatMap(({ key, node: inner }) => {
    const part = node.type === 'array' ? '*' : key;
    return valuesIn(inner, name === '' ? part : `${name}.${part}`, named || (part !== '*' && isNamedSecret(part)));
  });
  const { start, end, value } = node;
  const kind = KIND_AT.get(name);
  if (typeof value === 'number') return named && !kind ? [{ start, end, text: COVER }] : [];
  if (typeof value !== 'string' || value === '') return [];
  return (kind ? isCoveredIn(kind, value) : named || isCoveredIn('text', value) || saysSecret(value)) ? [{ start: start + 1, end: end - 1, text: COVER }] : [];
}

/** What opens and closes the comment stays. */
const coveredLine = (line) => `${/^\s*(?:\/\/|\/\*|\*)?\s*/.exec(line)[0]}${COVER}${line.trimEnd().endsWith('*/') ? ' */' : ''}`;
/** Line by line; all of its lines when it says a credential only as a whole. */
export function coveredComment(text) {
  if (!saysSecret(text)) return text;
  const lines = text.split('\n');
  const some = lines.some(saysSecret);
  return lines.map((line) => (!some || saysSecret(line) ? coveredLine(line) : line)).join('\n');
}

export function coveredText(text) {
  const { root, comments } = readText(text);
  const covers = [...valuesIn(root, '', false), ...comments.map(({ start, end, text: said }) => ({ start, end, text: coveredComment(said) }))].toSorted((a, b) => a.start - b.start);
  let at = 0;
  const pieces = covers.map((cover) => { const piece = text.slice(at, cover.start) + cover.text; at = cover.end; return piece; });
  return withoutTokens(pieces.join('') + text.slice(at), COVER);
}
