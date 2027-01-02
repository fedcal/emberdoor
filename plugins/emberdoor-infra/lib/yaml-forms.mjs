/**
 * Two YAML forms the kernel's small reader refuses, rewritten into forms it reads: a text block ("content: |") and a
 * one-line list ("tags: [a, b]"). Everything else is left as it is, so what the kernel refuses stays refused.
 * The same file is copied wherever it is needed: plugins are installed apart from each other.
 *
 *   plainForms(text, { item })   the same document, without those two forms. The kernel reads no list inside a list, so
 *                                "- [ufw, enable]" is refused unless `item` turns the words into one text
 */

const BLOCK = /^(\s*)((?:- +)*)((?:[^\s:#'"-]|-(?! ))[^:#'"]*: +|)([|>])([+-]?)\d?[+-]?\s*(?:#.*)?$/;
const ITEM = String.raw`(?:'(?:[^']|'')*'|"(?:[^"\\]|\\.)*"|[^\s,'"[\]{}#&*!|>%@][^,'"[\]{}#]*)`;
const FLOW = new RegExp(String.raw`^(\s*)((?:- +)*)([^\s:#'"[-][^:#'"]*:\s+|)\[\s*(${ITEM}(?:\s*,\s*${ITEM})*)\s*\]\s*(?:#.*)?$`);
const ITEMS = new RegExp(ITEM, 'g');

const indentOf = (line) => line.length - line.trimStart().length;

/** The lines of a text block opened at column `at`: everything indented further, and the empty lines between. */
function bodyOf(lines, from, at) {
  let end = from;
  while (end < lines.length && (lines[end].trim() === '' || indentOf(lines[end]) > at)) end += 1;
  return lines.slice(from, end);
}

function blockText(body, style, chomp) {
  const indent = Math.min(...body.filter((l) => l.trim()).map(indentOf));
  const kept = body.map((l) => l.slice(indent)).join('\n').replace(/\n+$/, '');
  return `${style === '>' ? kept.replace(/([^\n])\n(?=[^\n\s])/g, '$1 ') : kept}${chomp === '-' || !kept ? '' : '\n'}`;
}

const unquoted = (x) => (x[0] === '"' ? JSON.parse(x) : x[0] === "'" ? x.slice(1, -1).replaceAll("''", "'") : x);

export function plainForms(text, { item = null } = {}) {
  const lines = text.split(/\r?\n/);
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    const block = BLOCK.exec(lines[i]);
    const flow = block ? null : FLOW.exec(lines[i]);
    if (block && (block[2] || block[3])) {
      const [, indent, dashes, key, style, chomp] = block;
      // Inside a list item the key sits after the dash, and its text must sit further in than the key.
      const body = bodyOf(lines, i + 1, key ? indent.length + dashes.length : indent.length + dashes.trimEnd().length - 1);
      out.push(`${indent}${dashes}${key}${JSON.stringify(blockText(body, style, chomp))}`);
      i += body.length;
    } else if (flow && (flow[3] || (flow[2] && item))) {
      const [, indent, dashes, key, items] = flow;
      const list = items.match(ITEMS).map((x) => x.trim());
      if (key) out.push(`${indent}${dashes}${key.trimEnd()}`, ...list.map((x) => `${' '.repeat(indent.length + dashes.length + 2)}- ${x}`));
      else out.push(`${indent}${dashes}${JSON.stringify(item(list.map(unquoted)))}`);
    } else out.push(lines[i]);
  }
  return out.join('\n');
}
