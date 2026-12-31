// Emberdoor: reads a page or a component source into blocks of visible text with their place.
// Apache-2.0. Node >= 22, standard library only. A tolerant tag scanner, not a full HTML parser.
import { fenceStep, headingOf } from '../../../lib/markdown.mjs';

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const INLINE = new Set(['a', 'abbr', 'b', 'bdi', 'br', 'cite', 'del', 'em', 'i', 'ins', 'mark', 'q', 's', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'wbr', 'font', 'data']);
const OPAQUE = new Set(['script', 'style', 'code', 'pre', 'textarea']);
const CLOSES_SAME = new Set(['p', 'li', 'tr', 'td', 'th', 'dt', 'dd', 'option']);
const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ensp: ' ', emsp: ' ', thinsp: ' ', mdash: '—', ndash: '–', hellip: '…',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', times: '×', euro: '€', pound: '£', star: '☆', starf: '★', num: '#', percnt: '%', plus: '+',
  agrave: 'à', egrave: 'è', eacute: 'é', igrave: 'ì', ograve: 'ò', ugrave: 'ù', Egrave: 'È', deg: '°', ordm: 'º',
};

export const decode = (text) => text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (whole, name) => {
  if (name[0] !== '#') return ENTITIES[name] ?? whole;
  const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
});

/** Where the tag that starts at `from` ends, stepping over quoted values and {expressions}. */
function tagEnd(source, from) {
  let quote = '';
  let depth = 0;
  for (let i = from + 1; i < source.length; i += 1) {
    const c = source[i];
    if (quote) { if (c === quote) quote = ''; continue; }
    if (c === '"' || c === "'" || (depth > 0 && c === '`')) quote = c;
    else if (c === '{') depth += 1;
    else if (c === '}') depth -= 1;
    else if (c === '>' && depth <= 0) return i;
    else if (c === '<' && depth <= 0) return -1;
  }
  return -1;
}

function attributes(body) {
  const out = {};
  const pattern = /([^\s=/>"'{}]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|\{\s*["'`]([^"'`{}]*)["'`]\s*\}|([^\s"'>{}]+)))?/g;
  for (const m of body.matchAll(pattern)) {
    const name = m[1].toLowerCase() === 'classname' ? 'class' : m[1].toLowerCase();
    out[name] ??= decode(m[2] ?? m[3] ?? m[4] ?? m[5] ?? '');
  }
  return out;
}

const node = (tag, attrs, at, parent) => ({ tag, attrs, at, parent, children: [] });

/** A tree of `{ tag, attrs, children }` and `{ text }`. Comments are dropped; raw elements keep their text. */
export function parse(source) {
  const root = node('#root', {}, 0, null);
  let current = root;
  let last = 0;
  const text = (end) => { if (end > last) current.children.push({ text: source.slice(last, end), at: last, parent: current }); };
  const opening = /<(!--|!|\/?[a-zA-Z]|>|\/>)/g;
  for (let m = opening.exec(source); m; m = opening.exec(source)) {
    const at = m.index;
    if (m[1] === '!--') {
      const end = source.indexOf('-->', at + 4);
      text(at);
      last = opening.lastIndex = end < 0 ? source.length : end + 3;
      continue;
    }
    const end = tagEnd(source, at);
    if (end < 0) continue;
    text(at);
    last = opening.lastIndex = end + 1;
    const body = source.slice(at + 1, end);
    if (body.startsWith('!') || body === '' || body === '/') continue;
    if (body.startsWith('/')) {
      const name = body.slice(1).trim().toLowerCase();
      let open = current;
      while (open !== root && open.tag !== name) open = open.parent;
      if (open !== root) current = open.parent;
      continue;
    }
    const tag = /^[^\s/>]+/.exec(body)[0].toLowerCase();
    if (CLOSES_SAME.has(tag) && current.tag === tag) current = current.parent;
    const element = node(tag, attributes(body.slice(tag.length)), at, current);
    current.children.push(element);
    if (tag === 'script' || tag === 'style') {
      const close = new RegExp(`</${tag}\\s*>`, 'ig');
      close.lastIndex = last;
      const found = close.exec(source);
      element.raw = source.slice(last, found ? found.index : source.length);
      last = opening.lastIndex = found ? close.lastIndex : source.length;
    } else if (!VOID.has(tag) && !body.endsWith('/')) current = element;
  }
  text(source.length);
  return root;
}

export function walk(root, visit) {
  const queue = [root];
  while (queue.length) {
    const n = queue.pop();
    visit(n);
    for (let i = (n.children?.length ?? 0) - 1; i >= 0; i -= 1) queue.push(n.children[i]);
  }
}

const squeeze = (s) => decode(s).replace(/\s+/g, ' ').trim();

/** All the text under an element, code left out, and without what stands in the tags of `leave`. */
export function textOf(element, leave = new Set()) {
  const parts = [];
  const out = (n) => { for (let p = n.parent; p && p !== element; p = p.parent) if (leave.has(p.tag)) return true; return false; };
  walk(element, (n) => {
    if (n.text !== undefined && !OPAQUE.has(n.parent.tag) && !(leave.size && out(n))) parts.push(n.text);
  });
  return squeeze(parts.join(' '));
}

const NOT_ON_THE_PAGE = new Set(['title', 'noscript']);

/** The text a visitor reads on the page: not its title, not what is there for a browser without scripts. */
export const readableText = (root) => textOf(root, NOT_ON_THE_PAGE);

/** One block per element that is not inline: its own words and those of its inline children. */
export function blocksOf(root) {
  const blocks = [];
  const gather = (element, parts) => {
    for (const child of element.children) {
      if (child.text !== undefined) parts.push({ text: child.text, at: child.at + child.text.search(/\S|$/) });
      else if (OPAQUE.has(child.tag)) continue;
      else if (INLINE.has(child.tag)) { gather(child, parts); parts.push({ text: child.tag === 'br' ? ' ' : '' }); }
      else build(child);
    }
  };
  function build(element) {
    const parts = [];
    gather(element, parts);
    const text = squeeze(parts.map((p) => p.text).join(''));
    if (text) blocks.push({ text, at: parts.find((p) => p.text.trim())?.at ?? element.at, element });
  }
  build(root);
  return blocks.sort((a, b) => a.at - b.at);
}

/** `line:column`, both from 1. */
export function placeOf(source) {
  const starts = [0];
  for (let i = source.indexOf('\n'); i >= 0; i = source.indexOf('\n', i + 1)) starts.push(i + 1);
  return (at) => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (starts[mid] <= at) low = mid;
      else high = mid - 1;
    }
    return `${low + 1}:${at - starts[low] + 1}`;
  };
}

/** Markdown: fenced and inline code removed (lines kept), quoted runs turned into blockquote elements. */
export function markdownToMarkup(source) {
  let fence = null;
  let quoting = false;
  const lines = source.split('\n').map((line) => {
    const step = fenceStep(fence, line);
    fence = step.fence;
    if (fence !== null || step.mark) return '';
    const bare = line.replace(/`[^`]*`/g, ' ');
    const quote = /^\s*>\s?(.*)$/.exec(bare);
    if (quote) {
      const open = quoting ? '' : '<blockquote>';
      quoting = true;
      return `${open}${quote[1].replace(/^\[!\w+\]/, '')}`;
    }
    const close = quoting ? '</blockquote>' : '';
    quoting = false;
    if (bare.trim() === '') return `${close}</p>`;
    const heading = headingOf(bare);
    return heading ? `${close}<h2>${heading.text}</h2>` : /^\s*([-*+]|\d+\.)\s|^\s*\|/.test(bare) ? `${close}<li>${bare}</li>` : `${close}${/^\s*</.test(bare) ? '' : '<p>'}${bare}`;
  });
  return lines.join('\n');
}
