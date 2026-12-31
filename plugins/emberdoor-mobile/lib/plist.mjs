// Property lists in XML form, as a plain object. A binary list is not decoded: the caller says so.
import { parseXml } from './xml.mjs';

export const isBinaryPlist = (bytes) => bytes.subarray(0, 6).toString('latin1') === 'bplist';

function value(node) {
  if (node.tag === 'true' || node.tag === 'false') return node.tag === 'true';
  if (node.tag === 'array') return node.children.map(value);
  if (node.tag !== 'dict') return node.text;
  const pairs = [];
  for (let i = 0; i < node.children.length; i += 2) {
    const [key, item] = node.children.slice(i, i + 2);
    if (key.tag !== 'key' || !item) throw new Error('not a property list');
    pairs.push([key.text, value(item)]);
  }
  return Object.fromEntries(pairs);
}

export function parsePlist(text) {
  const root = parseXml(text);
  if (root.tag !== 'plist' || root.children.length !== 1 || root.children[0].tag !== 'dict') throw new Error('not a property list');
  return value(root.children[0]);
}
