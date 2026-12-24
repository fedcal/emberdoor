/**
 * Just enough of each syntax to find a declared version, for lib/eol-readers*.mjs. None of these is a
 * full parser: what they cannot follow they refuse or leave out, and the check then reports that nothing
 * declares the version. Every function is linear in its input. Node standard library only.
 */

/** Remove line and block comments outside quoted text. A quote ends at the line's end. */
export function stripComments(text) {
  let out = '';
  let quote = null;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quote) {
      if (c === '\\') { out += c + (text[i + 1] ?? ''); i += 1; continue; }
      if (c === quote || c === '\n') quote = null;
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '/' && text[i + 1] === '/') {
      const end = text.indexOf('\n', i);
      if (end === -1) return out;
      i = end - 1;
      continue;
    } else if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      if (end === -1) return out;
      i = end + 1;
      out += ' ';
      continue;
    }
    out += c;
  }
  return out;
}

/** The text of a one-line TOML string, or null. */
export function tomlString(raw) {
  const m = /^(?:"((?:[^"\\]|\\.)*)"|'([^']*)')\s*(?:#.*)?$/.exec(raw);
  return m ? m[1] ?? m[2] : null;
}

/** One-line `key = value` pairs with their table. Text inside """ or ''' blocks is skipped. */
export function tomlEntries(text) {
  const out = [];
  let table = '';
  let block = null;
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (block) { if (t.includes(block)) block = null; continue; }
    const header = /^\[([^[\]]{1,200})\]\s*(?:#.*)?$/.exec(t);
    if (header) { table = header[1].trim(); continue; }
    if (t.startsWith('[[')) { table = '[['; continue; }
    const pair = /^("[^"]{1,200}"|[\w.-]{1,200})\s*=\s*(\S.*)$/.exec(t);
    if (!pair) continue;
    const opener = /^("""|''')/.exec(pair[2])?.[1];
    if (opener) { if (!pair[2].slice(3).includes(opener)) block = opener; continue; }
    out.push({ table, key: pair[1].replace(/^"|"$/g, ''), value: pair[2] });
  }
  return out;
}

const MAX_XML_DEPTH = 200;

/** The end of a tag that starts at `from`, minding quoted attributes; -1 when it never ends. */
function tagEnd(text, from) {
  let quote = null;
  for (let i = from; i < text.length; i += 1) {
    const c = text[i];
    if (quote) { if (c === quote) quote = null; } else if (c === '"' || c === "'") quote = c;
    else if (c === '>') return i;
  }
  return -1;
}

/**
 * An element tree { name, text, children }, or null when the markup is not closed, nests too deep or has a
 * document type (which could define entities). Attributes are ignored and entities are not expanded.
 */
export function xmlTree(text) {
  const root = { name: '', text: '', children: [] };
  const stack = [root];
  let i = 0;
  while (i < text.length) {
    const open = text.indexOf('<', i);
    if (open === -1) break;
    stack.at(-1).text += text.slice(i, open);
    const skip = [['<!--', '-->'], ['<![CDATA[', ']]>'], ['<?', '?>']].find(([s]) => text.startsWith(s, open));
    if (skip) {
      const end = text.indexOf(skip[1], open + skip[0].length);
      if (end === -1) return null;
      if (skip[0] === '<![CDATA[') stack.at(-1).text += text.slice(open + 9, end);
      i = end + skip[1].length;
      continue;
    }
    if (text[open + 1] === '!') return null;
    const end = tagEnd(text, open + 1);
    if (end === -1) return null;
    const name = /^\/?([\w.:-]{1,200})/.exec(text.slice(open + 1, Math.min(end, open + 210)))?.[1]?.replace(/^.*:/, '');
    if (!name) return null;
    if (text[open + 1] === '/') {
      if (stack.length === 1 || stack.pop().name !== name) return null;
    } else {
      const node = { name, text: '', children: [] };
      stack.at(-1).children.push(node);
      if (text[end - 1] !== '/') stack.push(node);
      if (stack.length > MAX_XML_DEPTH) return null;
    }
    i = end + 1;
  }
  return stack.length === 1 ? root : null;
}

export const child = (node, ...names) => names.reduce((n, name) => n?.children.find((c) => c.name === name), node);
export const valueOf = (node) => (node && node.children.length === 0 ? node.text.trim() : null);

/** Every element with this name, at any depth. */
export function everyElement(node, name) {
  return node.children.flatMap((c) => [...(c.name === name ? [c] : []), ...everyElement(c, name)]);
}
