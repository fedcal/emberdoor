// Emberdoor: finds the signs that data/look-rules.json describes.
// Apache-2.0. Node >= 22, standard library only. Used by check-look.mjs.
//
// Each detector takes the sources, the numbers of its rule and the colour tokens, and returns the places
// where the sign is. A sign written in CSS and one written with utility classes are the same sign.

import { linearSrgbToOklab, parseCssColor, toLinear } from '../../design-tokens/scripts/check-token-contrast.mjs';
import { attribute, splitList } from './read-sources.mjs';

const MAX_VALUE = 20000;
const MAX_TOKEN = 2000; // a longer token is an embedded picture, not a colour or a size

/** A value with its var() references replaced, as far as the tokens are known. */
export function expand(value, tokens) {
  const known = (name) => { const t = tokens.get(name); return t && t.length <= MAX_TOKEN ? t : undefined; };
  let v = value;
  for (let round = 0; round < 10 && v.includes('var(') && v.length < MAX_VALUE; round += 1) {
    v = v.replace(/var\(\s{0,8}(--[\w-]{1,120})\s{0,8}(?:,([^()]{0,400}))?\)/g, (_, name, fallback) => known(name) ?? fallback ?? 'unknown');
  }
  return v.slice(0, MAX_VALUE);
}

/** Lightness is not used: hue in degrees and chroma, in OKLCH. */
export function hueOf(rgb) {
  const [, a, b] = linearSrgbToOklab(rgb.map(toLinear));
  return { chroma: Math.hypot(a, b), hue: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 };
}

const coloursIn = (value) => (value.match(/#[0-9a-f]{3,8}\b|\b(?:rgb|hsl|oklab|oklch)a?\([^()]{0,120}\)|\b[a-z]{3,20}\b/gi) ?? [])
  .map(parseCssColor).filter((c) => c && c.alpha > 0).map((c) => ({ ...c, ...hueOf(c.rgb) }));

const px = (t) => { const m = /^(-?\d{0,6}\.?\d{0,6})(px|rem|em)?$/.exec(t); return m && m[1] !== '' ? Number(m[1]) * (m[2] === 'rem' || m[2] === 'em' ? 16 : 1) : NaN; };

/** Opening tags with their class names, for signs written as utility classes. */
const classed = (pages) => pages.flatMap(({ file, parts }) => parts.filter((p) => p.kind === 'open')
  .map((p) => ({ where: `${file} <${p.name}>`, names: (attribute(p.attributes, 'class(?:Name)?') || '').split(/\s/).filter(Boolean) }))
  .filter((p) => p.names.length));

const placed = (d) => `${d.file} ${d.selector}`;
const NEUTRAL_NAMES = new Set(['slate', 'gray', 'grey', 'zinc', 'neutral', 'stone', 'black', 'white', 'transparent']);
const utilityColour = (name, prefix) => { const m = new RegExp(`^${prefix}-([a-z]{3,12})-\\d{2,3}(?:/\\d{1,3})?$`).exec(name); return m && !NEUTRAL_NAMES.has(m[1]) ? m[1] : null; };

/** Hue ranges go upwards from `from` to `to`. */
const within = (c, rule) => c.chroma >= rule.minChroma && c.hue >= rule.from && c.hue <= rule.to;

function gradientHue({ declarations, pages }, rule, tokens) {
  const css = declarations.filter((d) => !d.name.startsWith('--') && d.value.length < MAX_VALUE)
    .filter((d) => { const v = expand(d.value, tokens); return /(?:linear|radial|conic)-gradient\(/i.test(v) && coloursIn(v.slice(v.search(/gradient\(/i))).some((c) => within(c, rule)); });
  const names = classed(pages).filter(({ names: list }) => list.some((c) => /^bg-(?:gradient-to|linear|radial|conic)\b/.test(c))
    && list.some((c) => ['from', 'via', 'to'].some((p) => rule.utilities.includes(utilityColour(c, p)))));
  return [...css.map(placed), ...names.map((x) => x.where)];
}

const MESSAGE = /quote|alert|callout|note|notice|warn|error|danger|success|info|toast|message|active|selected|current|nav|menu|tab/i;
const BOX = /card|tile|feature|panel|box/i;

function sideStripe({ declarations, pages }, rule, tokens) {
  const rounded = new Set(declarations.filter((d) => d.name === 'border-radius' && !/^0\w{0,3}$/.test(d.value)).map(placed));
  const css = declarations.filter((d) => d.name === 'border-left' || d.name === 'border-inline-start')
    .filter((d) => !MESSAGE.test(d.selector) && (rounded.has(placed(d)) || BOX.test(d.selector)))
    .filter((d) => { const v = expand(d.value, tokens); return v.split(/\s/).some((t) => px(t) >= rule.minPx) && coloursIn(v).some((c) => c.chroma >= rule.minChroma); });
  const names = classed(pages).filter(({ names: list }) => list.some((c) => /^rounded(?:-(?!none)|$)/.test(c)) && !list.some((c) => MESSAGE.test(c))
    && list.some((c) => { const m = /^border-[ls]-(\d{1,2})$/.exec(c); return m && Number(m[1]) >= rule.minPx; })
    && list.some((c) => utilityColour(c, 'border(?:-[ls])?')));
  return [...css.map(placed), ...names.map((x) => x.where)];
}

function glow({ declarations, pages }, rule, tokens) {
  const glows = (shadow) => {
    const lengths = shadow.replace(/[a-z]{3,6}\([^()]{0,120}\)|#[0-9a-f]{3,8}/gi, ' ').split(/\s/).map(px).filter(Number.isFinite);
    return lengths[2] >= rule.minBlurPx && coloursIn(shadow).some((c) => c.chroma >= rule.minChroma && c.alpha >= rule.minAlpha);
  };
  const css = declarations.filter((d) => d.name === 'box-shadow' && splitList(expand(d.value, tokens)).some(glows));
  const names = classed(pages).filter(({ names: list }) => list.some((c) => /^shadow-(?:xl|2xl)$/.test(c)) && list.some((c) => utilityColour(c, 'shadow')));
  return [...css.map(placed), ...names.map((x) => x.where)];
}

const EMOJI = /^(?!\p{Regional_Indicator})(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F)/u;
const ONLY_EMOJI = /^[\p{Emoji_Presentation}\p{Extended_Pictographic}\p{Emoji_Modifier}\u200D\uFE0F]{1,8}$/u;
const LABELS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'a', 'button']);
const decoded = (t) => t.replace(/&#(x[0-9a-f]{1,5}|\d{1,6});/gi, (_, c) => { const k = c[0].toLowerCase() === 'x' ? parseInt(c.slice(1), 16) : Number(c); return k <= 0x10ffff ? String.fromCodePoint(k) : ' '; });

function emojiIcon({ pages }, rule) {
  const places = pages.flatMap(({ file, parts }) => parts.flatMap((p, i) => {
    if (p.kind !== 'text') return [];
    const t = decoded(p.text.slice(0, 200)).trim();
    if (!EMOJI.test(t)) return [];
    const before = parts[i - 1];
    const label = before?.kind === 'open' && LABELS.has(before.name);
    return label || (p.text.length < 200 && ONLY_EMOJI.test(t)) ? [`${file} ${before?.name ? `<${before.name}> ` : ''}${[...t].slice(0, 1).join('')}`] : [];
  }));
  return places.length >= rule.minCount ? places : [];
}

export const DETECTORS = { 'gradient-hue': gradientHue, 'side-stripe': sideStripe, glow, 'emoji-icon': emojiIcon };

/** True when the brand colour itself has the hue the rule is about. */
export const brandHasIt = (seed, rule) => { const c = seed && parseCssColor(seed); return Boolean(c && rule.yieldsToBrand && within(hueOf(c.rgb), rule)); };
