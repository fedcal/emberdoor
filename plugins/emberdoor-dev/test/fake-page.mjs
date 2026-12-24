// A page small enough to reason about, for the collector of `check-rendered-page`. Apache-2.0.
//
// The collector runs inside the browser, where Node neither sees nor measures it. Here it runs in the
// test process, on a page whose boxes, styles and scrolling are declared by the test. This proves what
// the collector concludes from a layout; that a real browser reports such a layout is proven by the
// browser tests in check-page.test.mjs.

const INHERITED = ['visibility', 'color'];
const INITIAL = {
  visibility: 'visible', color: 'rgb(0, 0, 0)', opacity: '1', position: 'static', overflowX: 'visible', overflowY: 'visible',
  backgroundColor: 'rgba(0, 0, 0, 0)', backgroundImage: 'none', backgroundClip: 'border-box', transform: 'none', clipPath: 'none', clip: 'auto',
  textShadow: 'none', textOverflow: 'clip', webkitLineClamp: 'none', webkitTextStrokeWidth: '0px', pointerEvents: 'auto',
};

/** One compound selector, optionally after `parent > `. Anything else throws, as an invalid selector does. */
function matches(el, selector) {
  const steps = selector.trim().split(/\s*>\s*/);
  const compound = (node, text) => {
    let rest = text;
    const eat = (re) => { const m = re.exec(rest); if (m) rest = rest.slice(m[0].length); return m; };
    let ok = true;
    while (rest) {
      let m;
      if ((m = eat(/^:not\(([^()]+)\)/))) ok = !compound(node, m[1]) && ok;
      else if ((m = eat(/^\[([\w-]+)(?:="([^"]*)")?\]/))) ok = (m[2] === undefined ? node.attrs[m[1]] !== undefined : node.attrs[m[1]] === m[2]) && ok;
      else if ((m = eat(/^#([\w-]+)/))) ok = node.id === m[1] && ok;
      else if ((m = eat(/^\.([\w-]+)/))) ok = node.classList.includes(m[1]) && ok;
      else if ((m = eat(/^(\*|[a-z][\w-]*)/))) ok = (m[1] === '*' || node.localName === m[1]) && ok;
      else throw new SyntaxError(`'${selector}' is not a valid selector`);
    }
    return ok;
  };
  const last = compound(el, steps.at(-1));
  if (steps.length === 1) return last;
  return last && el.parentElement !== null && matches(el.parentElement, steps.slice(0, -1).join(' > '));
}
const matchesAny = (el, list) => list.split(',').map((s) => matches(el, s)).includes(true);

class FakeElement {
  constructor(localName, options, content) {
    const { id = '', class: names = '', box = null, style = {}, attrs = {}, animations = [], shadow = false, lines = null, ...own } = options;
    Object.assign(this, { nodeType: 1, localName, id, classList: names.split(' ').filter(Boolean), box, css: style, attrs, animations, lines, parentElement: null, page: null, ...own });
    this.shadowRoot = shadow ? {} : null;
    this.childNodes = [];
    this.append(...content);
  }

  append(...content) {
    for (const item of content) {
      const node = typeof item === 'string' ? { nodeType: 3, textContent: item, owner: this } : item;
      if (node.nodeType === 1) { node.parentElement = this; node.adopt(this.page); }
      this.childNodes.push(node);
    }
  }
  adopt(page) { this.page = page; this.children.forEach((c) => c.adopt(page)); }
  remove() { this.parentElement.childNodes = this.parentElement.childNodes.filter((n) => n !== this); this.parentElement = null; }

  get children() { return this.childNodes.filter((n) => n.nodeType === 1); }
  get descendants() { return this.children.flatMap((c) => [c, ...c.descendants]); }
  querySelectorAll(list) { return this.descendants.filter((el) => matchesAny(el, list)); }
  closest(list) { for (let n = this; n; n = n.parentElement) if (matchesAny(n, list)) return n; return null; }
  contains(other) { for (let n = other; n; n = n.parentElement) if (n === this) return true; return false; }
  getAttribute(name) { return this.attrs[name] ?? null; }
  getAnimations() { return this.animations.map(({ playState = 'running', iterations = 1 }) => ({ playState, effect: { getTiming: () => ({ iterations }) } })); }

  get isFixed() { for (let n = this; n; n = n.parentElement) if (n.css.position === 'fixed') return true; return false; }
  /** `[x, y, width, height]` on the page, as the window shows it now. Fixed boxes do not scroll. */
  onScreen([x, y, width, height]) {
    const top = this.isFixed ? y : y - this.page.scrollY;
    return { left: x, top, width, height, right: x + width, bottom: top + height };
  }
  getBoundingClientRect() { return this.onScreen(this.box ?? [0, 0, 0, 0]); }
  getClientRects() { return this.box ? [this.getBoundingClientRect()] : []; }
  scrollIntoView() { if (!this.isFixed) this.page.scroll(this.box[1] + this.box[3] / 2 - this.page.height / 2); }

  get computed() {
    const inherited = Object.fromEntries(INHERITED.map((k) => [k, this.parentElement?.computed[k] ?? INITIAL[k]]));
    const { overflow, ...own } = Object.fromEntries(Object.entries(this.css).map(([k, v]) => [k, typeof v === 'function' ? v(this.page.now) : v]));
    const s = { ...INITIAL, ...inherited, ...(overflow ? { overflowX: overflow, overflowY: overflow } : {}), ...own };
    return { ...s, overflow: s.overflowX === s.overflowY ? s.overflowX : `${s.overflowX} ${s.overflowY}` };
  }
}

/** `el('p', { box: [x, y, width, height], style, … }, 'text', child, …)`. A text has the box of its element unless `lines` is given. */
export const el = (localName, options = {}, ...content) => new FakeElement(localName, options, content);

/** An image. `loads: 'late'` finishes while it is waited for, `'never'` does not; `decodes` is what decode() finds. */
export const image = ({ loads = 'done', naturalWidth = 0, decodes = false, ...options }) => el('img', {
  naturalWidth, complete: loads === 'done',
  decode: () => (decodes === 'never' ? new Promise(() => {}) : decodes ? Promise.resolve() : Promise.reject(new Error('EncodingError'))),
  loads, ...options,
});

/**
 * Runs `collect` on a page and returns `{ facts, page }`. Time is simulated: a wait costs nothing, and
 * timers fire in the order in which they are due.
 */
export async function collectFrom(collect, content, { width = 400, height = 800, tall = height, wide = width, viewport = true, body = {}, onScroll = () => {}, ...options } = {}) {
  const head = el('head', {}, ...(viewport ? [el('meta', { attrs: { name: 'viewport' } })] : []));
  const bodyElement = content === null ? null : el('body', { box: [0, 0, width, tall], ...body }, ...content);
  const root = el('html', { box: [0, 0, width, tall], scrollWidth: wide, scrollHeight: tall }, head, ...(bodyElement ? [bodyElement] : []));
  if (bodyElement) bodyElement.scrollWidth = width;

  const page = {
    width, height, scrollY: 0, now: 0, waits: [], scrolls: [], root, body: bodyElement,
    scroll(y) { page.scrollY = Math.min(Math.max(0, y), Math.max(0, root.scrollHeight - height)); page.scrolls.push(page.scrollY); onScroll(page); },
  };
  root.adopt(page);

  const timers = [];
  let pumping = false;
  const pump = () => {
    pumping = false;
    if (timers.length === 0) return;
    timers.sort((a, b) => a.due - b.due);
    const next = timers.shift();
    page.now = Math.max(page.now, next.due);
    next.fire();
    schedule();
  };
  function schedule() { if (!pumping && timers.length) { pumping = true; setImmediate(pump); } }
  const later = (fire, ms) => { page.waits.push(ms); timers.push({ fire, due: page.now + ms }); schedule(); };

  const images = root.querySelectorAll('img');
  for (const img of images.filter((i) => i.loads === 'late')) {
    let listener = null;
    Object.defineProperty(img, 'onload', { set(f) { listener = f; timers.push({ due: page.now + 200, fire: () => { img.complete = true; listener(); } }); schedule(); } });
  }

  /** The probe of the collector makes everything answer the hit test; without it `pointer-events: none` is passed through. */
  const probed = () => root.querySelectorAll('style').some((s) => /pointer-events:\s*auto\s*!important/.test(s.textContent));
  const holds = (n, x, y) => { const r = n.getBoundingClientRect(); return x >= r.left && x < r.right && y >= r.top && y < r.bottom; };
  const document = {
    documentElement: root, body: bodyElement, images,
    querySelector: (s) => root.querySelectorAll(s)[0] ?? null,
    querySelectorAll: (s) => [...(matchesAny(root, s) ? [root] : []), ...root.querySelectorAll(s)],
    createElement: (localName) => el(localName),
    createRange: () => {
      let text = null;
      return {
        selectNodeContents(node) { text = node; },
        getClientRects() { const o = text.owner; return (o.lines ?? (o.box ? [o.box] : [])).map((b) => o.onScreen(b)); },
      };
    },
    elementFromPoint: (x, y) => (bodyElement?.descendants ?? [])
      .filter((n) => holds(n, x, y) && n.computed.visibility === 'visible' && (probed() || n.computed.pointerEvents !== 'none')).at(-1) ?? bodyElement ?? root,
  };
  const globals = {
    document, setTimeout: later, getComputedStyle: (n) => n.computed, SVGElement: class {},
    window: { innerHeight: height, scrollX: 0, scrollTo: ({ top }) => page.scroll(top) },
  };

  const before = Object.keys(globals).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  for (const [k, value] of Object.entries(globals)) Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  try {
    return { facts: await collect({ width, ...options }, globals), page };
  } finally {
    for (const [k, was] of before) { if (was) Object.defineProperty(globalThis, k, was); else delete globalThis[k]; }
  }
}
