// Enough XML to read a drawing: elements, attributes and text. No dependency, no rendering.

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (e[0] !== '#') return ENTITIES[e] ?? m;
  const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return n <= 0x10ffff ? String.fromCodePoint(n) : m;
});

const TOKEN = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>[]*(?:\[[\s\S]*?\])?>|<\/([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)|(<)/g;

/** The root element as { tag, attrs, children, text }, or null when the file is not well formed. */
export function parseSvg(source) {
  const root = { tag: '#root', attrs: {}, children: [] };
  const stack = [root];
  for (const m of source.matchAll(TOKEN)) {
    const [, cdata, close, open, attrs, selfClosed, text, stray] = m;
    const top = stack[stack.length - 1];
    if (stray) return null;
    if (cdata !== undefined || text !== undefined) top.children.push({ tag: '#text', text: cdata ?? decode(text) });
    else if (close) {
      if (top.tag !== close) return null;
      stack.pop();
    } else if (open) {
      const element = { tag: open, attrs: {}, children: [] };
      for (const a of attrs.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) element.attrs[a[1]] = decode(a[2] ?? a[3]);
      top.children.push(element);
      if (!selfClosed) stack.push(element);
    }
  }
  if (stack.length !== 1) return null;
  return root.children.find((c) => c.tag === 'svg') ?? null;
}

export const textOf = (node) => (node.tag === '#text' ? node.text : node.children.map(textOf).join(''));

/** A presentation property, from `style` first, then from the attribute. */
export function property(node, name) {
  const style = new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([^;]+)`).exec(node.attrs?.style ?? '');
  return style ? style[1].trim() : node.attrs?.[name];
}

/** The uniform scale a transform applies, or null when it turns, skews or stretches. */
export function scaleOf(transform) {
  let scale = 1;
  if (!transform) return scale;
  const rest = transform.replace(/(translate|scale|matrix)\s*\(([^)]*)\)/g, (m, kind, inside) => {
    const n = inside.split(/[\s,]+/).filter(Boolean).map(Number);
    if (kind === 'translate') return '';
    const [sx, sy] = kind === 'scale' ? [n[0], n[1] ?? n[0]] : [n[0], n[3]];
    if (!(sx > 0) || sx !== sy || (kind === 'matrix' && (n[1] !== 0 || n[2] !== 0))) return m;
    scale *= sx;
    return '';
  });
  return rest.replace(/[\s,]+/g, '') ? null : scale;
}

/** #rgb, #rrggbb, rgb(r, g, b), white and black as [r, g, b]; anything else is null. */
export function colour(value) {
  const s = String(value ?? '').trim().toLowerCase();
  if (s === 'white') return [255, 255, 255];
  if (s === 'black') return [0, 0, 0];
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(s)?.[1];
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
  }
  const rgb = /^rgb\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})\s*\)$/.exec(s);
  return rgb ? rgb.slice(1).map(Number) : null;
}
