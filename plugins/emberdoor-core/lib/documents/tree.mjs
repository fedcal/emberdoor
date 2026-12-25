/**
 * An element tree over the kernel's XML tokenizer, with namespaces resolved and tags checked to
 * nest. A DOCTYPE is refused: no office program writes one, and the tokenizer's skipping it would
 * let a file say one thing to us and another to its reader.
 */
import { tokenizeXml } from '../parse/xml.mjs';
import { ok, cnm, guard, dict } from '../parse/result.mjs';
import { MAX_INPUT_BYTES } from '../parse/text.mjs';

export const MAX_PART_BYTES = MAX_INPUT_BYTES;
const MAX_DEPTH = 256;
/** For one file, across all its parts: what bounds the memory and the time of every later step. */
export const MAX_ELEMENTS = 1_000_000;
export const MAX_XML_BYTES = 96 * 1024 * 1024;

const split = (name) => {
  const at = name.indexOf(':');
  return at === -1 ? ['', name] : [name.slice(0, at), name.slice(at + 1)];
};

function element(token, inherited) {
  let ns = inherited;
  for (const [name, value] of Object.entries(token.attrs)) {
    if (name !== 'xmlns' && !name.startsWith('xmlns:')) continue;
    // Chained, not copied: a copy per element costs the product of declarations and elements.
    if (ns === inherited) ns = Object.create(inherited);
    ns[name === 'xmlns' ? '' : name.slice(6)] = value;
  }
  const [prefix, local] = split(token.name);
  if (prefix && ns[prefix] === undefined) return null;
  const attrs = [];
  for (const [name, value] of Object.entries(token.attrs)) {
    if (name === 'xmlns' || name.startsWith('xmlns:')) continue;
    const [p, l] = split(name);
    attrs.push({ uri: p ? (ns[p] ?? '') : '', local: l, value });
  }
  if (attrs.length > 1 && new Set(attrs.map((a) => `${a.uri} ${a.local}`)).size !== attrs.length) return null;
  return { name: token.name, uri: ns[prefix] ?? '', local, attrs, children: [], text: '', ns };
}

/** What one file may still use. Every part of a file is parsed against the same budget. */
export const newBudget = () => ({ elements: MAX_ELEMENTS, bytes: MAX_XML_BYTES });

/** bytes -> root element, or could-not-measure. */
export function parseTree(bytes, budget = newBudget()) {
  return guard(() => {
    budget.bytes -= bytes.length;
    if (budget.bytes < 0) return cnm('too-large', `the XML of the file is larger than ${MAX_XML_BYTES} bytes`);
    const tokens = tokenizeXml(bytes, { maxTokens: 3 * budget.elements + 8 });
    if (tokens.reason === 'too-many-tokens') return cnm('too-many-elements', `the file has more than ${MAX_ELEMENTS} XML elements`);
    if (!tokens.ok) return tokens;
    const top = { children: [], ns: Object.assign(dict(), { xml: 'http://www.w3.org/XML/1998/namespace' }) };
    const stack = [top];
    for (const token of tokens.value) {
      const parent = stack[stack.length - 1];
      if (token.type === 'doctype') return cnm('doctype', 'a part has a DOCTYPE, which office files do not use');
      if (token.type === 'text' || token.type === 'cdata') {
        if (stack.length === 1 && token.value.trim() !== '') return cnm('bad-xml', 'text outside the root element');
        if (stack.length > 1) parent.text += token.value;
      } else if (token.type === 'open' || token.type === 'selfclose') {
        const node = element(token, parent.ns);
        if (!node) return cnm('bad-xml', 'an element uses an undeclared prefix or repeats an attribute');
        budget.elements -= 1;
        if (budget.elements < 0) return cnm('too-many-elements', `the file has more than ${MAX_ELEMENTS} XML elements`);
        if (stack.length === 1 && top.children.length) return cnm('bad-xml', 'a part has two root elements');
        parent.children.push(node);
        if (token.type === 'open') stack.push(node);
        if (stack.length > MAX_DEPTH) return cnm('too-deep', 'elements are nested too deeply');
      } else if (token.type === 'close') {
        if (stack.length === 1 || parent.name !== token.name) return cnm('bad-xml', 'tags do not nest');
        stack.pop();
      }
    }
    if (stack.length !== 1 || !top.children.length) return cnm('truncated-part', 'a part ends before its root element is closed');
    return ok(top.children[0]);
  });
}

/** Every element of the tree, root first, in document order. */
export function* walk(node) {
  const stack = [node];
  while (stack.length) {
    const next = stack.pop();
    yield next;
    for (let i = next.children.length - 1; i >= 0; i -= 1) stack.push(next.children[i]);
  }
}

export const all = (node, local) => [...walk(node)].filter((n) => n.local === local);
/** A child of the parent's own namespace, so that a look-alike of another one does not win. */
export const child = (node, local) => node?.children.find((n) => n.local === local && n.uri === node.uri);
/** An attribute without a prefix, or with the element's own namespace. */
export const attr = (node, local) => node?.attrs.find((a) => a.local === local && (a.uri === '' || a.uri === node.uri))?.value;
/** An on/off value: present without a value means on. */
export const isOn = (value) => !['0', 'false', 'off', 'none'].includes(value ?? '1');
