// Emberdoor: reads built HTML into a flat list of elements, in document order. Apache-2.0. Node >= 22, no install.
//
// Not a browser: it follows the common rules for tags that may be left open and never fails on bad markup.
// Every loop moves forward, so that a hostile page costs time in proportion to its size.

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style', 'textarea', 'title']);
/** Opening the key ends an open element named in the list, inside the nearest container. */
const ENDS = {
  li: [['li'], ['ul', 'ol', 'menu']], option: [['option'], ['select', 'datalist', 'optgroup']], optgroup: [['option', 'optgroup'], ['select']],
  dt: [['dt', 'dd'], ['dl']], dd: [['dt', 'dd'], ['dl']], tr: [['td', 'th', 'tr'], ['table', 'tbody', 'thead', 'tfoot']], td: [['td', 'th'], ['tr', 'table']], th: [['td', 'th'], ['tr', 'table']],
};
const BLOCKS = new Set(['address', 'article', 'aside', 'blockquote', 'details', 'div', 'dl', 'fieldset', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'ul']);
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', rarr: '→', larr: '←', times: '×', raquo: '»', laquo: '«' };

export const decode = (s) => (s.includes('&') ? s.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|([a-z]{2,8}));/gi, (all, hex, dec, name) => {
  if (name) return ENTITIES[name.toLowerCase()] ?? all;
  const code = hex ? parseInt(hex, 16) : Number(dec);
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
}) : s);

const ATTRIBUTE = /[\s/]*([^\s/>=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]*)))?/y;
const TAG = /<(\/?)([a-zA-Z][^\s/>]*)/y;

/**
 * @returns {{nodes: object[]}} each node: `tag`, `attrs` (Map), `parent`, `index`, `end` (one past its last
 * descendant), `line`, and `parts`: its own text and children in order.
 */
export function parseHtml(source) {
  const text = source.replace(/<!--[\s\S]*?(?:-->|$)/g, (m) => m.replace(/[^\n]/g, ' '));
  const root = { tag: '#root', attrs: new Map(), parent: null, index: -1, line: 1, parts: [] };
  const nodes = [];
  const stack = [root];
  const open = new Map();
  let at = 0;
  let line = 1;
  let counted = 0;
  const lineAt = (i) => { for (; counted < i; counted += 1) if (text.charCodeAt(counted) === 10) line += 1; return line; };
  const pop = () => { const n = stack.pop(); n.end = nodes.length; open.set(n.tag, open.get(n.tag) - 1); return n; };
  const say = (value) => { if (value) stack.at(-1).parts.push(decode(value)); };
  const closeOpen = (names, stops) => {
    for (let i = stack.length - 1; i > 0 && i > stack.length - 40; i -= 1) {
      if (stops.includes(stack[i].tag)) return;
      if (names.includes(stack[i].tag)) { while (stack.length > i) pop(); return; }
    }
  };
  while (at < text.length) {
    const next = text.indexOf('<', at);
    if (next === -1) { say(text.slice(at)); break; }
    if (next > at) say(text.slice(at, next));
    TAG.lastIndex = next;
    const m = TAG.exec(text);
    if (!m) { // a doctype, or a stray "<"
      const skip = /[!?]/.test(text[next + 1] ?? '') ? text.indexOf('>', next) : next;
      at = skip === -1 ? text.length : skip + 1;
      continue;
    }
    const tag = m[2].toLowerCase();
    const attrs = new Map();
    let i = TAG.lastIndex;
    for (;;) {
      ATTRIBUTE.lastIndex = i;
      const a = ATTRIBUTE.exec(text);
      if (!a) break;
      i = ATTRIBUTE.lastIndex;
      const name = a[1].toLowerCase();
      if (!attrs.has(name)) attrs.set(name, decode(a[2] ?? a[3] ?? a[4] ?? ''));
    }
    const close = text.indexOf('>', i);
    at = close === -1 ? text.length : close + 1;
    if (m[1]) {
      if (open.get(tag) > 0) while (stack.length > 1 && pop().tag !== tag);
      continue;
    }
    if (ENDS[tag]) closeOpen(...ENDS[tag]);
    if (BLOCKS.has(tag) && open.get('p') > 0) closeOpen(['p'], ['button', 'td', 'th', 'li', 'div', 'section', 'main', 'article', 'form']);
    const parent = stack.at(-1);
    const node = { tag, attrs, parent, index: nodes.length, end: nodes.length + 1, line: lineAt(next), parts: [] };
    nodes.push(node);
    parent.parts.push(node);
    if (VOID.has(tag) || (text[close - 1] === '/' && parent.tag === 'svg')) continue;
    stack.push(node);
    open.set(tag, (open.get(tag) ?? 0) + 1);
    if (RAW.has(tag)) {
      const end = indexOfClosing(text, tag, at);
      node.parts.push(tag === 'textarea' || tag === 'title' ? decode(text.slice(at, end)) : text.slice(at, end));
      pop();
      at = text.indexOf('>', end) === -1 ? text.length : text.indexOf('>', end) + 1;
    }
  }
  while (stack.length > 1) pop();
  return { nodes };
}

function indexOfClosing(text, tag, from) {
  const closing = new RegExp(`</${tag}`, 'gi');
  closing.lastIndex = from;
  return closing.exec(text)?.index ?? text.length;
}

export const attr = (node, name) => node.attrs.get(name);
export const classesOf = (node) => (node.classes ??= (attr(node, 'class') ?? '').split(/\s+/).filter(Boolean));

/** The node and its ancestors, nearest first. */
export function* up(node) { for (let n = node; n && n.tag !== '#root'; n = n.parent) yield n; }
export const closest = (node, test) => { for (const n of up(node)) if (test(n)) return n; return null; };

/** Text of an element in order, leaving out every subtree for which `skip` is true. No recursion. */
export function textOf(node, skip = () => false) {
  const out = [];
  const work = [node];
  while (work.length) {
    const item = work.pop();
    if (typeof item === 'string') { out.push(item); continue; }
    if (item !== node && (['script', 'style', 'template', 'noscript'].includes(item.tag) || skip(item))) continue;
    if (item !== node) { work.push(' '); }
    for (let i = item.parts.length - 1; i >= 0; i -= 1) work.push(item.parts[i]);
    if (item !== node) out.push(' ');
  }
  return out.join('').replace(/\s+/g, ' ').trim();
}
