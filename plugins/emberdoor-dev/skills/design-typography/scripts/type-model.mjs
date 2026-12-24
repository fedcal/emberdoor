// Emberdoor: what stylesheets, or a manifest, say about type: families, sizes, widths, heading space.
// Apache-2.0. Node >= 22, standard library only. Used by check-type.mjs.
//
// Only rules outside a condition such as @media are read, so the model is the page before any breakpoint. A size in
// clamp() is read at both ends.

import { buildThemes } from '../../design-tokens/scripts/check-token-contrast.mjs';
import { expand } from '../../design-direction/scripts/look-detectors.mjs';
import { attribute, splitList, without } from '../../design-direction/scripts/read-sources.mjs';

// Characters in one line, measured on 2026-12-24 from the advance widths of 13 proportional fonts installed on
// macOS (named in references/measures.md), over a paragraph of English and one of Italian. One `ch` is the width
// of a zero, which is wider than the average letter: it held 1.16 to 1.54 characters. One em held 1.98 to 2.58.
// "least" is the smallest figure, so that a finding holds for every one of those fonts.
const PER_CH = { least: 1.16, about: 1.27 };
const PER_EM = { least: 1.98, about: 2.29 };
const MONO_PER_EM = 1 / 0.6;

const INSTALLED = new Set(['arial', 'helvetica', 'helvetica neue', 'georgia', 'times', 'times new roman', 'courier', 'courier new', 'verdana', 'tahoma', 'trebuchet ms', 'palatino', 'palatino linotype', 'cambria', 'calibri', 'candara', 'constantia', 'consolas', 'menlo', 'monaco', 'charter', 'impact', 'gill sans', 'optima', 'avenir', 'avenir next', 'iowan old style', 'baskerville', 'futura', 'didot']);
const SYSTEM_UI = new Set(['system-ui', '-apple-system', 'blinkmacsystemfont', 'ui-sans-serif', 'ui-rounded', 'sans-serif', 'segoe ui', 'segoe ui variable']);
const SYSTEM_SERIF = new Set(['serif', 'ui-serif']);
const SYSTEM_MONO = new Set(['monospace', 'ui-monospace', 'sf mono', 'menlo', 'monaco', 'consolas', 'courier', 'courier new']);
const KEYWORDS = new Set(['inherit', 'initial', 'unset', 'revert', 'revert-layer', 'normal', '']);

const ROOT_PX = 16; // the initial font size of browsers unless a person changed it
// Margins and sizes, in em, that a browser applies by itself: HTML Standard, "Rendering", read 2026-12-24.
const BROWSER = { p: [1, 1], h2: [0.83, 1.5], h3: [1, 1.17], h4: [1.33, 1], h5: [1.67, 0.83], h6: [2.33, 0.67] };

const READING_TAGS = new Set(['p', 'li', 'dd', 'blockquote', 'article']);
const READING_CLASS = /(?:^|[-_])(?:prose|article|markdown|rich-?text|post|entry|story|copy)(?:[-_](?:body|content|text))?$/i;
const SMALL_PRINT = new Set(['code', 'pre', 'kbd', 'samp', 'sub', 'sup']); // set beside other text on purpose, a little smaller
const PAGE_BOXES = new Set(['main', 'body', 'html', ':root']);

/** A length in pixels, or null when this script cannot know it. */
export function toPx(value, em, root = ROOT_PX) {
  const v = value.trim().toLowerCase();
  if (/^[+-]?0(?:\.0{1,9})?$/.test(v)) return 0;
  const m = /^([+-]?(?:\d{1,6}(?:\.\d{0,9})?|\.\d{1,9}))(px|rem|em|pt)$/.exec(v);
  if (!m) return null;
  const unit = { px: 1, pt: 96 / 72, rem: root, em }[m[2]];
  return unit === undefined || unit === null ? null : Number(m[1]) * unit;
}

const call = (value, name) => (value.trim().toLowerCase().startsWith(`${name}(`) && value.trim().endsWith(')') ? splitList(value.trim().slice(name.length + 1, -1)) : null);

/** A size on small and on large screens; null at an end that cannot be known. */
function ends(value, em, root) {
  const c = call(value, 'clamp');
  if (c?.length === 3) return { small: toPx(c[0], em, root), large: toPx(c[2], em, root) };
  const px = toPx(value, em, root);
  return { small: px, large: px };
}

/** A percentage and an em are the same thing in a font size. */
const inEm = (value) => value.replace(/^(\d{1,4}(?:\.\d{0,4})?)%$/, (_, n) => `${n / 100}em`);

/** Splits on spaces outside parentheses and quotes. */
function tokensOf(value) {
  const out = [''];
  let depth = 0;
  let quote = null;
  for (const c of value) {
    if (quote) { if (c === quote) quote = null; } else if (c === '"' || c === "'") quote = c;
    else if (c === '(') depth += 1;
    else if (c === ')') depth -= 1;
    if (/\s/.test(c) && !quote && depth <= 0) out.push(''); else out[out.length - 1] += c;
  }
  return out.filter(Boolean);
}

/** `font: italic 700 1rem/1.5 "A", serif` as separate declarations. */
function longhands(d) {
  if (d.name !== 'font') return [d];
  const tokens = tokensOf(d.value.split('/').map((s) => s.trim()).join('/'));
  const i = tokens.findIndex((t) => /^(?:\d{0,6}\.?\d{1,9}(?:px|rem|em|pt|%|[a-z]{2,4})|(?:clamp|calc|min|max)\()/i.test(t));
  if (i === -1) return [];
  const [size, height] = tokens[i].split('/');
  return [['font-size', size], ['font-family', tokens.slice(i + 1).join(' ')], ...(height ? [['line-height', height]] : [])].map(([name, value]) => ({ ...d, name, value }));
}

const MAX_SELECTORS = 32; // what one selector may stand for, once its :is() lists are written out

/**
 * The plain selectors that one selector stands for: `.prose :is(h2,h3):not(.plain)` is `.prose h2` and `.prose h3`.
 * What :not(), :has() and :nth-…() add is not used here.
 */
function plainSelectors(selector) {
  let all = [selector];
  for (let round = 0; round < 8 && all.some((s) => s.includes('(')); round += 1) {
    all = all.flatMap((one) => {
      const s = one.replace(/:(?:not|has|nth-[a-z-]{1,20})\([^()]{0,400}\)/g, '');
      const list = /:(?:where|is)\(([^()]{0,400})\)/.exec(s);
      if (!list) return [s];
      return splitList(list[1]).map((inner) => s.slice(0, list.index) + (inner.startsWith(':') ? '' : inner) + s.slice(list.index + list[0].length));
    }).slice(0, MAX_SELECTORS);
  }
  return [...new Set(all.map((s) => s.trim()))].filter(Boolean);
}

/** The element a selector ends on, without its classes and attributes: `.prose h2.big` gives `h2`. */
const lastPart = (selector) => selector.split(/[\s>+~]/).filter(Boolean).at(-1) ?? '';
const tagOf = (selector) => { const p = lastPart(selector); return p.includes(':') && p !== ':root' ? '' : (/^(?:[a-z][a-z0-9]{0,20}|:root|\*)/i.exec(p)?.[0] ?? '').toLowerCase(); };
const classesOf = (selector) => (lastPart(selector).includes(':') ? [] : lastPart(selector).split(/[.[#]/).slice(1));

const unquote = (s) => s.trim().replace(/^["']|["']$/g, '').trim();

/** What a stack asks for first, grouped: every spelling of the system interface font is one family. */
export function familyOf(stack, selector = '') {
  const names = splitList(stack).map(unquote);
  const first = names[0] ?? '';
  const key = first.toLowerCase();
  if (KEYWORDS.has(key) || key.startsWith('<')) return null;
  const forCode = /^(?:code|pre|kbd|samp)$/.test(tagOf(selector)) || SYSTEM_MONO.has(key) || /mono$|\bmono\b/i.test(first) || ['monospace', 'ui-monospace'].includes(names.at(-1).toLowerCase());
  const kind = forCode ? 'code' : /\bicons?\b|material symbols|font awesome/i.test(first) ? 'icon' : 'text';
  if (SYSTEM_UI.has(key)) return { name: 'system interface font', kind, installed: true };
  if (SYSTEM_SERIF.has(key)) return { name: 'system serif', kind, installed: true };
  return { name: first, kind, installed: INSTALLED.has(key) || SYSTEM_MONO.has(key) };
}

/** Fonts the visitor's browser downloads: @font-face with a url(), and font services named in @import or a link. */
function shippedFonts(sources) {
  const names = new Set();
  const services = new Set();
  let face = null;
  for (const d of sources.declarations) {
    if (!d.conditions.some((c) => c.startsWith('@font-face'))) { face = null; continue; }
    if (d.name === 'font-family') { face = { ...face, name: unquote(d.value) }; } else if (d.name === 'src') face = { ...face, url: /url\(/i.test(d.value) };
    if (face?.name && face.url) { names.add(face.name); face = null; }
  }
  const styles = [...sources.stylesheets.map((s) => s.text), ...sources.pages.flatMap((p) => p.parts.filter((x) => x.kind === 'raw' && x.name === 'style').map((x) => x.text))];
  const imports = styles.flatMap((t) => [...without(t, '/*', '*/').matchAll(/@import\s{1,20}(?:url\(\s{0,9})?(?:"([^"\n]{1,2000})"|'([^'\n]{1,2000})'|([^\s)"']{1,2000}))/g)].map((m) => m[1] ?? m[2] ?? m[3]));
  const links = sources.pages.flatMap((p) => p.parts.filter((x) => x.kind === 'open' && x.name === 'link' && /\bstylesheet\b/i.test(x.attributes)).map((x) => attribute(x.attributes, 'href')));
  for (const url of [...imports, ...links].map((u) => u.replaceAll('&amp;', '&'))) {
    if (!/^(?:https?:)?\/\//.test(url)) continue;
    const asked = new URLSearchParams(url.split('?')[1] ?? '').getAll('family').flatMap((f) => f.split('|')).map((f) => f.split(':')[0].trim()).filter(Boolean);
    asked.forEach((f) => names.add(f));
    if (!asked.length && /typekit|fonts?\./i.test(url)) services.add(url.slice(0, 120));
  }
  return { names: [...names], services: [...services] };
}

/** The most room a width leaves, as characters of text. `size` is the font size in pixels. */
function charactersIn(value, size, root, mono) {
  const inside = call(value, 'min') ?? (call(value, 'clamp')?.slice(2)) ?? [value];
  const all = inside.map((v) => {
    const ch = /^(\d{1,4}(?:\.\d{0,6})?)ch$/i.exec(v.trim());
    if (ch) return mono ? { least: Number(ch[1]), about: Number(ch[1]) } : { least: ch[1] * PER_CH.least, about: ch[1] * PER_CH.about };
    const px = toPx(v, size, root);
    if (!px) return null;
    return mono ? { least: (px / size) * MONO_PER_EM, about: (px / size) * MONO_PER_EM } : { least: (px / size) * PER_EM.least, about: (px / size) * PER_EM.about };
  }).filter(Boolean);
  return all.sort((a, b) => a.least - b.least)[0] ?? null;
}

const ONLY_VIEWPORT = (v) => /\d(?:[sld]?v(?:w|h|i|b|min|max))\b/i.test(v) && !/\d(?:px|rem|em|pt|ch|%)/i.test(v);
/** The block sides a margin or padding declaration sets, as [above, below]; null when it sets neither. */
const sideOf = (box, name, value) => {
  const t = tokensOf(value);
  if (name === box) return [t[0], t[2] ?? t[0]];
  if (name === `${box}-block`) return [t[0], t[1] ?? t[0]];
  if (name === `${box}-top` || name === `${box}-block-start`) return [value, null];
  if (name === `${box}-bottom` || name === `${box}-block-end`) return [null, value];
  return null;
};

/**
 * The space above and below each heading between two paragraphs. Vertical margins of neighbours collapse into
 * the larger one, so the margins of the paragraphs count; the padding of the heading is added. In a flex or
 * grid container margins do not collapse.
 */
function headingSpace(rules, sizeOf, root) {
  /** For each selector, the sides it declares, in order. */
  const sidesIn = (box) => {
    const bySelector = new Map();
    for (const d of rules) {
      const sides = sideOf(box, d.name, d.value);
      if (!sides) continue;
      if (!bySelector.has(d.selector)) bySelector.set(d.selector, []);
      bySelector.get(d.selector).push(sides);
    }
    return bySelector;
  };
  const margins = sidesIn('margin');
  const paddings = sidesIn('padding');
  const targets = [...margins.keys()].filter((s) => /^h[2-6]$/.test(tagOf(s)));
  const space = (selector, declared, initial) => {
    const tag = tagOf(selector);
    const size = sizeOf(selector) ?? sizeOf(tag) ?? (sizeOf('body') ?? root) * BROWSER[tag][1];
    const sides = [initial(tag) * size, initial(tag) * size];
    for (const from of ['*', tag, selector]) {
      for (const s of declared.get(from) ?? []) s.forEach((v, i) => { if (v !== null) sides[i] = toPx(v, size, root); });
    }
    return sides;
  };
  const marginsOf = (selector) => space(selector, margins, (tag) => BROWSER[tag][0]);
  return targets.map((selector) => {
    const [above, below] = marginsOf(selector);
    const inside = space(selector, paddings, () => 0);
    const [paragraphAbove, paragraphBelow] = marginsOf(selector.replace(/h[2-6][^\s>+~]{0,200}$/i, 'p'));
    const readable = [above, below, ...inside, paragraphAbove, paragraphBelow].every(Number.isFinite) && [above, below, ...inside].some((v) => v !== 0);
    return { name: selector, above: readable ? Math.max(above, paragraphBelow) + inside[0] : null, below: readable ? Math.max(below, paragraphAbove) + inside[1] : null };
  });
}

const BASE = new Set(['*', 'body', 'html', ':root']);
const INHERITS = new Set(['inherit', 'unset', 'revert', 'revert-layer']);

/** The reading text whose line height nobody can tell: its own is "normal" or unknown, or nothing around it sets one. */
function withoutHeight(reading, declared, readable) {
  const unknown = [...declared.keys()].filter((s) => !readable.has(s));
  const given = (s) => readable.has(s) || readable.has(tagOf(s)) || [...readable].some((h) => BASE.has(h) || s.startsWith(`${h} `));
  const bare = reading.filter((s) => !declared.has(s) && !given(s));
  const all = [...unknown, ...bare];
  return all.length || readable.size ? all : ['the reading text'];
}

/** Everything the rules need, read from stylesheets and templates. */
export function modelFromSources(sources, reading = null) {
  const notes = [];
  const unmeasured = [];
  const tokens = buildThemes(sources.declarations.filter((d) => d.name.startsWith('--'))).themes.get('default');
  const read = sources.declarations.filter((d) => !d.conditions.some((c) => c.startsWith('@font-face')));
  const always = read.filter((d) => d.conditions.length === 0);
  const rules = always.filter((d) => !d.name.startsWith('--'))
    .flatMap((d) => longhands({ ...d, value: expand(d.value, tokens) }))
    .flatMap((d) => splitList(d.selector).flatMap(plainSelectors).map((selector) => ({ ...d, selector })));
  const named = (name) => new Map(rules.filter((d) => d.name === name).map((d) => [d.selector, d.value]));
  const inMedia = read.filter((d) => d.conditions.length > 0 && /^(?:font|max-width|margin)/.test(d.name)).length;
  if (inMedia) notes.push(`${inMedia} declarations about type inside a condition (@media, @supports, @container) were not read`);

  const sizeRules = named('font-size');
  const rootRule = sizeRules.get(':root') ?? sizeRules.get('html') ?? '';
  const percent = /^(\d{1,4}(?:\.\d{0,4})?)%$/.exec(rootRule);
  const root = percent ? (ROOT_PX * Number(percent[1])) / 100 : toPx(rootRule, ROOT_PX) || ROOT_PX;
  // A plain `h1` or `p` is taken to sit in the body; any other element may sit in text of another size.
  const bodySize = ends(inEm(sizeRules.get('body') ?? '1em'), root, root).small ?? root;
  const parentOf = (where) => (where === 'body' ? root : /^(?:p|h[1-6])$/.test(where) ? bodySize : undefined);
  const sizes = [...sizeRules].filter(([s]) => s !== ':root' && s !== 'html' && !SMALL_PRINT.has(tagOf(s))).map(([where, value]) => ({ where, value, ...ends(inEm(value), parentOf(where), root) }));
  for (const [name, value] of tokens) {
    if (!/^--(?:font-size|text)-[a-z0-9-]{1,60}$/.test(name) || name.includes('--', 2)) continue;
    const e = ends(expand(value, tokens), undefined, root);
    if (e.small >= 8 && e.large >= 8) sizes.push({ where: name, value, ...e });
  }
  const smallest = new Map(sizes.map((s) => [s.where, s.small]));
  const sizeOf = (selector) => smallest.get(selector) ?? undefined;
  const body = sizeOf('body') ?? sizeOf('p') ?? root;
  const skipped = sizes.filter((s) => (s.small === null || s.large === null) && !KEYWORDS.has(s.value) && !ONLY_VIEWPORT(s.value));
  if (skipped.length) notes.push(`${skipped.length} sizes were not compared, because they depend on another size (em, %, calc): ${skipped.slice(0, 4).map((s) => `${s.where} ${s.value}`).join(', ')}`);

  const families = [];
  const unknown = [];
  for (const d of rules.filter((x) => x.name === 'font-family')) {
    if (/^(?:unknown\b|var\(|$)/.test(splitList(d.value)[0] ?? '')) { unknown.push(d.selector); continue; }
    const f = familyOf(d.value, d.selector);
    if (f && !families.some((x) => x.name.toLowerCase() === f.name.toLowerCase())) families.push({ ...f, where: d.selector });
  }

  if (unknown.length) unmeasured.push(`the family of ${unknown.slice(0, 4).join(', ')}${unknown.length > 4 ? ` and ${unknown.length - 4} more` : ''}: the token it uses is not set in these files`);

  const isReading = (s) => (reading ? reading.includes(s) : READING_TAGS.has(tagOf(s)) || classesOf(s).some((c) => READING_CLASS.test(c)));
  const mono = familyOf(named('font-family').get('body') ?? '')?.kind === 'code';
  const widths = rules.filter((d) => d.name === 'max-width' || d.name === 'max-inline-size')
    .map((d) => ({ where: d.selector, characters: charactersIn(d.value, sizeOf(d.selector) ?? body, root, mono) })).filter((w) => w.characters);
  const heights = new Map([...named('line-height')].filter(([s, v]) => (isReading(s) || BASE.has(s)) && !INHERITS.has(v)));
  const lineHeights = [...heights].map(([where, v]) => ({ where, value: /^\d{0,3}\.?\d{1,6}$/.test(v) ? Number(v) : /^\d{1,4}(?:\.\d{0,3})?%$/.test(v) ? parseFloat(v) / 100 : (toPx(v, sizeOf(where) ?? body, root) ?? NaN) / (sizeOf(where) ?? body) })).filter((h) => h.value > 0);

  return {
    families, ...shippedOf(sources), sizes, body, notes, unmeasured,
    zoom: [...sizeRules].filter(([, v]) => ONLY_VIEWPORT(v)).map(([where, value]) => ({ where, value })),
    widths: widths.filter((w) => isReading(w.where)),
    pageWidths: widths.filter((w) => PAGE_BOXES.has(tagOf(w.where))),
    headings: headingSpace(rules, sizeOf, root),
    lineHeights,
    noLineHeight: withoutHeight([...new Set(rules.map((d) => d.selector).filter(isReading))], heights, new Set(lineHeights.map((h) => h.where))),
  };
}

function shippedOf(sources) {
  const { names, services } = shippedFonts(sources);
  return { shipped: names, services };
}

/** The same model from values a person wrote down, for a product with no stylesheet. */
export function modelFromValues(values) {
  const list = (v) => (Array.isArray(v) ? v : []);
  const families = list(values.families).map((f) => familyOf(String(f))).filter(Boolean);
  return {
    families,
    shipped: families.filter((f) => !f.installed).map((f) => f.name),
    services: [],
    sizes: list(values.sizes).filter(Number.isFinite).map((px) => ({ where: `size ${px}`, small: px, large: px })),
    body: Number.isFinite(values.body) ? values.body : ROOT_PX,
    zoom: [],
    widths: Number.isFinite(values.lineLength) ? [{ where: 'reading text', characters: { least: values.lineLength, about: values.lineLength } }] : [],
    pageWidths: [],
    headings: list(values.headings).map((h) => ({ name: h.name ?? 'heading', above: h.above ?? null, below: h.below ?? null })),
    noLineHeight: Number.isFinite(values.lineHeight) ? [] : ['the reading text'],
    lineHeights: Number.isFinite(values.lineHeight) ? [{ where: 'reading text', value: values.lineHeight }] : [],
    notes: [],
    unmeasured: [],
  };
}
