/**
 * Read the YAML of a detection rule with the kernel's small YAML reader.
 *
 *   readRules(text, parseYaml)   [{ rule } | { error }], one for each document of the file
 *
 * The kernel reads block maps, block lists and one-line values, and refuses the rest. Rules also use two harmless forms
 * that are rewritten here first: a text block ("description: |") and a one-line list ("tags: [a, b]"). Anything else the
 * kernel refuses stays refused: a rule nobody could read is reported as not read, never as clean.
 */

const BLOCK = /^(\s*)((?:- +)*)((?:[^\s:#'"-]|-(?! ))[^:#'"]*: +|)([|>])[+-]?\d?[+-]?\s*(?:#.*)?$/;
const ITEM = String.raw`(?:'(?:[^']|'')*'|"(?:[^"\\]|\\.)*"|[^\s,'"[\]{}#&*!|>%@][^,'"[\]{}#]*)`;
const FLOW = new RegExp(String.raw`^(\s*)((?:- +)*)([^\s:#'"][^:#'"]*):\s+\[\s*(${ITEM}(?:\s*,\s*${ITEM})*)\s*\]\s*(?:#.*)?$`);

const indentOf = (line) => line.length - line.trimStart().length;

/** The lines that belong to a text block opened at column `at`, and how many they are. */
function blockBody(lines, from, at) {
  let end = from;
  while (end < lines.length && (lines[end].trim() === '' || indentOf(lines[end]) > at)) end += 1;
  return lines.slice(from, end);
}

function simplified(text) {
  const lines = text.split(/\r?\n/);
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    const block = BLOCK.exec(lines[i]);
    const flow = block ? null : FLOW.exec(lines[i]);
    if (block && (block[2] || block[3])) {
      const [, indent, dashes, key] = block;
      // Inside a list item the key sits after the dash, and its text must sit further in than the key.
      const at = key ? indent.length + dashes.length : indent.length + dashes.trimEnd().length - 1;
      const body = blockBody(lines, i + 1, at);
      out.push(`${indent}${dashes}${key}${JSON.stringify(body.map((l) => l.trim()).join('\n').trim())}`);
      i += body.length;
    } else if (flow) {
      const [, indent, dashes, key, items] = flow;
      const pad = ' '.repeat(indent.length + dashes.length + 2);
      out.push(`${indent}${dashes}${key}:`, ...items.match(new RegExp(ITEM, 'g')).map((x) => `${pad}- ${x.trim()}`));
    } else out.push(lines[i]);
  }
  return out.join('\n');
}

export function readRules(text, parseYaml) {
  const documents = text.replace(/^\uFEFF/, '').split(/^---[ \t]*(?:#.*)?$/m).filter((d) => d.split(/\r?\n/).some((l) => l.trim() && !l.trim().startsWith('#')));
  return documents.map((d) => {
    const got = parseYaml(simplified(d));
    if (!got.ok) return { error: `${got.reason}${got.detail ? `: ${got.detail}` : ''}` };
    return got.value !== null && typeof got.value === 'object' && !Array.isArray(got.value) ? { rule: got.value } : { error: 'it is not a map of names and values' };
  });
}
