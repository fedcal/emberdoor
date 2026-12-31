// A small XML reader for manifests, network security configurations and property lists.
// It reads elements, attributes and text, and throws on a file that is not well formed: a check
// that half-reads a file would report its other half as clean. No entity is defined or fetched.

const TOKEN = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE(?:[^<>[]|\[[^\]]*\])*>|<\/([^\s>]+)\s*>|<([A-Za-z_][^\s/>]*)((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)|(<)/g;
const ATTR = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const NAMED = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };

const decode = (s) => s.replace(/&(#x[0-9a-fA-F]{1,6}|#\d{1,7}|[a-z]+);/g, (all, e) => {
  if (e[0] !== '#') return NAMED[e] ?? all;
  const code = e[1] === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return code <= 0x10ffff ? String.fromCodePoint(code) : all;
});

export function parseXml(source) {
  const top = { tag: '', attrs: {}, children: [], text: '' };
  const stack = [top];
  for (const m of source.matchAll(TOKEN)) {
    const [, cdata, closing, opening, attributes, selfClosing, text, stray] = m;
    const node = stack.at(-1);
    if (stray) throw new Error('not well formed XML');
    if (cdata !== undefined) node.text += cdata;
    else if (text !== undefined) node.text += decode(text);
    else if (closing !== undefined) {
      if (stack.length === 1 || node.tag !== closing) throw new Error('not well formed XML');
      stack.pop();
    } else if (opening !== undefined) {
      const attrs = Object.fromEntries([...attributes.matchAll(ATTR)].map((a) => [a[1], decode(a[2] ?? a[3])]));
      const child = { tag: opening, attrs, children: [], text: '' };
      node.children.push(child);
      if (!selfClosing) stack.push(child);
    }
  }
  if (stack.length !== 1 || top.children.length !== 1) throw new Error('not well formed XML');
  return top.children[0];
}

export const childrenOf = (node, tag) => node.children.filter((c) => c.tag === tag);

/** Every element below `node`, itself included, with its ancestors' tags. */
export function* walkXml(node, above = []) {
  yield { node, above };
  for (const c of node.children) yield* walkXml(c, [...above, node.tag]);
}
