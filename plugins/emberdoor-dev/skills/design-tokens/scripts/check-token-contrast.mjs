#!/usr/bin/env node
// Emberdoor: design token contrast validator.
// Apache-2.0. Node >= 22, standard library only. No install, no network.
//
// Usage:
//   node check-token-contrast.mjs <tokens.css> [more.css ...] [--manifest tokens.manifest.json]
//                                [--theme dark] [--complete] [--json report.json]
//
// Parses CSS custom properties per theme, resolves var() chains, composites translucent colours and
// checks every pair declared in the manifest against its WCAG 2.2 threshold.
//
// Exit codes: 0 every pair was measured and passes; 1 at least one pair fails (or, with --complete,
// a theme lacks a colour token); 2 nothing fails but something could not be measured: no pairs, an
// unknown theme, a missing file, an undefined token, a colour this script cannot read.
//
// This file stays self-contained so that a project can copy it. The exported colour functions are
// the only contrast implementation in the plugin: the palette scripts import them from here.

import { readFileSync, writeFileSync, existsSync, realpathSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const DEFAULT_THRESHOLDS = { text: 4.5, 'large-text': 3, 'non-text': 3, enhanced: 7 };
const SC = {
  text: 'WCAG 2.2 SC 1.4.3 Contrast (Minimum) (AA)',
  'large-text': 'WCAG 2.2 SC 1.4.3 Contrast (Minimum) (AA), large text',
  'non-text': 'WCAG 2.2 SC 1.4.11 Non-text Contrast (AA)',
  enhanced: 'WCAG 2.2 SC 1.4.6 Contrast (Enhanced) (AAA)',
};

// ---------- colour maths ----------
// sRGB transfer function, matrices and OKLab: CSS Color Module Level 4
// (https://www.w3.org/TR/css-color-4/, read 2026-12-17). Relative luminance and contrast ratio:
// WCAG 2.2 (https://www.w3.org/TR/WCAG22/, read 2026-12-17).

const mul = (m, v) => m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);

const LIN_SRGB_TO_XYZ = [
  [506752 / 1228815, 87881 / 245763, 12673 / 70218],
  [87098 / 409605, 175762 / 245763, 12673 / 175545],
  [7918 / 409605, 87881 / 737289, 1001167 / 1053270],
];
const XYZ_TO_LIN_SRGB = [
  [12831 / 3959, -329 / 214, -1974 / 3959],
  [-851781 / 878810, 1648619 / 878810, 36519 / 878810],
  [705 / 12673, -2585 / 12673, 705 / 667],
];
const XYZ_TO_LMS = [
  [0.8190224379967030, 0.3619062600528904, -0.1288737815209879],
  [0.0329836539323885, 0.9292868615863434, 0.0361446663506424],
  [0.0481771893596242, 0.2642395317527308, 0.6335478284694309],
];
const LMS_TO_OKLAB = [
  [0.2104542683093140, 0.7936177747023054, -0.0040720430116193],
  [1.9779985324311684, -2.4285922420485799, 0.4505937096174110],
  [0.0259040424655478, 0.7827717124575296, -0.8086757549230774],
];
const LMS_TO_XYZ = [
  [1.2268798758459243, -0.5578149944602171, 0.2813910456659647],
  [-0.0405757452148008, 1.1122868032803170, -0.0717110580655164],
  [-0.0763729366746601, -0.4214933324022432, 1.5869240198367816],
];
const OKLAB_TO_LMS = [
  [1, 0.3963377773761749, 0.2158037573099136],
  [1, -0.1055613458156586, -0.0638541728258133],
  [1, -0.0894841775298119, -1.2914855480194092],
];

/** One sRGB channel, 0 to 255, to linear light, 0 to 1. */
export const toLinear = (c) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
/** One linear-light channel to an sRGB channel, 0 to 255, not rounded. */
export const fromLinear = (c) => 255 * (Math.abs(c) <= 0.0031308
  ? 12.92 * c
  : Math.sign(c) * (1.055 * Math.abs(c) ** (1 / 2.4) - 0.055));

export const xyzToOklab = (xyz) => mul(LMS_TO_OKLAB, mul(XYZ_TO_LMS, xyz).map(Math.cbrt));
export const linearSrgbToOklab = (lin) => xyzToOklab(mul(LIN_SRGB_TO_XYZ, lin));
export const oklabToLinearSrgb = (lab) => mul(XYZ_TO_LIN_SRGB, mul(LMS_TO_XYZ, mul(OKLAB_TO_LMS, lab).map((c) => c ** 3)));

/** WCAG relative luminance of an sRGB colour given as three channels, 0 to 255. */
export const luminance = ([r, g, b]) => 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);

/** WCAG contrast ratio. Never rounded: "4.499:1 would not meet the 4.5:1 threshold" (Understanding SC 1.4.3). */
export function contrastRatio(fg, bg) {
  const a = luminance(fg);
  const b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

/** A ratio for people to read, cut and not rounded, so that a failing 4.4999 never prints as 4.50. */
export const showRatio = (r) => (Math.floor(r * 100) / 100).toFixed(2);

/** A translucent colour over an opaque one, in sRGB as browsers do by default. */
export const composite = (top, alpha, under) => top.map((c, i) => c * alpha + under[i] * (1 - alpha));

// Named colours of CSS Color 4, section "Named Colors".
const NAMED = new Map([
  'aliceblue:f0f8ff antiquewhite:faebd7 aqua:00ffff aquamarine:7fffd4 azure:f0ffff beige:f5f5dc',
  'bisque:ffe4c4 black:000000 blanchedalmond:ffebcd blue:0000ff blueviolet:8a2be2 brown:a52a2a',
  'burlywood:deb887 cadetblue:5f9ea0 chartreuse:7fff00 chocolate:d2691e coral:ff7f50',
  'cornflowerblue:6495ed cornsilk:fff8dc crimson:dc143c cyan:00ffff darkblue:00008b darkcyan:008b8b',
  'darkgoldenrod:b8860b darkgray:a9a9a9 darkgreen:006400 darkgrey:a9a9a9 darkkhaki:bdb76b',
  'darkmagenta:8b008b darkolivegreen:556b2f darkorange:ff8c00 darkorchid:9932cc darkred:8b0000',
  'darksalmon:e9967a darkseagreen:8fbc8f darkslateblue:483d8b darkslategray:2f4f4f',
  'darkslategrey:2f4f4f darkturquoise:00ced1 darkviolet:9400d3 deeppink:ff1493 deepskyblue:00bfff',
  'dimgray:696969 dimgrey:696969 dodgerblue:1e90ff firebrick:b22222 floralwhite:fffaf0',
  'forestgreen:228b22 fuchsia:ff00ff gainsboro:dcdcdc ghostwhite:f8f8ff gold:ffd700 goldenrod:daa520',
  'gray:808080 green:008000 greenyellow:adff2f grey:808080 honeydew:f0fff0 hotpink:ff69b4',
  'indianred:cd5c5c indigo:4b0082 ivory:fffff0 khaki:f0e68c lavender:e6e6fa lavenderblush:fff0f5',
  'lawngreen:7cfc00 lemonchiffon:fffacd lightblue:add8e6 lightcoral:f08080 lightcyan:e0ffff',
  'lightgoldenrodyellow:fafad2 lightgray:d3d3d3 lightgreen:90ee90 lightgrey:d3d3d3 lightpink:ffb6c1',
  'lightsalmon:ffa07a lightseagreen:20b2aa lightskyblue:87cefa lightslategray:778899',
  'lightslategrey:778899 lightsteelblue:b0c4de lightyellow:ffffe0 lime:00ff00 limegreen:32cd32',
  'linen:faf0e6 magenta:ff00ff maroon:800000 mediumaquamarine:66cdaa mediumblue:0000cd',
  'mediumorchid:ba55d3 mediumpurple:9370db mediumseagreen:3cb371 mediumslateblue:7b68ee',
  'mediumspringgreen:00fa9a mediumturquoise:48d1cc mediumvioletred:c71585 midnightblue:191970',
  'mintcream:f5fffa mistyrose:ffe4e1 moccasin:ffe4b5 navajowhite:ffdead navy:000080 oldlace:fdf5e6',
  'olive:808000 olivedrab:6b8e23 orange:ffa500 orangered:ff4500 orchid:da70d6 palegoldenrod:eee8aa',
  'palegreen:98fb98 paleturquoise:afeeee palevioletred:db7093 papayawhip:ffefd5 peachpuff:ffdab9',
  'peru:cd853f pink:ffc0cb plum:dda0dd powderblue:b0e0e6 purple:800080 rebeccapurple:663399',
  'red:ff0000 rosybrown:bc8f8f royalblue:4169e1 saddlebrown:8b4513 salmon:fa8072 sandybrown:f4a460',
  'seagreen:2e8b57 seashell:fff5ee sienna:a0522d silver:c0c0c0 skyblue:87ceeb slateblue:6a5acd',
  'slategray:708090 slategrey:708090 snow:fffafa springgreen:00ff7f steelblue:4682b4 tan:d2b48c',
  'teal:008080 thistle:d8bfd8 tomato:ff6347 turquoise:40e0d0 violet:ee82ee wheat:f5deb3 white:ffffff',
  'whitesmoke:f5f5f5 yellow:ffff00 yellowgreen:9acd32',
].join(' ').split(' ').map((e) => e.split(':')));

const number = (t, whole) => {
  if (t === 'none') return 0;
  const m = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(%?)$/.exec(t);
  if (!m) return NaN;
  return m[2] ? (parseFloat(m[1]) / 100) * whole : parseFloat(m[1]);
};
const hue = (t) => {
  if (t === 'none') return 0;
  const m = /^([+-]?(?:\d+\.?\d*|\.\d+))(deg|grad|rad|turn)?$/.exec(t);
  if (!m) return NaN;
  return parseFloat(m[1]) * { deg: 1, grad: 0.9, rad: 180 / Math.PI, turn: 360 }[m[2] ?? 'deg'];
};
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function hslToRgb(h, s, l) {
  const H = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((H / 60) % 2) - 1));
  const m = l - c / 2;
  const seg = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(H / 60) % 6] ?? [NaN, NaN, NaN]; // a hue that is no number
  return seg.map((v) => (v + m) * 255);
}

/**
 * Reads hex, rgb(), hsl(), oklab(), oklch() and the named colours.
 * @returns {{rgb:number[], alpha:number, outOfGamut?:boolean}|null} null when it cannot read the value
 */
export function parseCssColor(raw) {
  const v = String(raw).trim().toLowerCase();
  if (v === 'transparent') return { rgb: [0, 0, 0], alpha: 0 };
  if (NAMED.has(v)) return parseCssColor(`#${NAMED.get(v)}`);
  let m = /^#([0-9a-f]+)$/.exec(v);
  if (m) {
    const h = m[1].length <= 4 ? [...m[1]].map((c) => c + c).join('') : m[1];
    if (h.length !== 6 && h.length !== 8) return null;
    const at = (i) => parseInt(h.slice(i, i + 2), 16);
    return { rgb: [at(0), at(2), at(4)], alpha: h.length === 8 ? at(6) / 255 : 1 };
  }
  m = /^(rgb|hsl|oklab|oklch)a?\(([^()]*)\)$/.exec(v);
  if (!m) return null;
  const parts = m[2].split(/[\s,/]+/).filter(Boolean);
  if (parts.length !== 3 && parts.length !== 4) return null;
  const alpha = parts.length === 4 ? clamp(number(parts[3], 1), 0, 1) : 1;
  let rgb;
  if (m[1] === 'rgb') rgb = parts.slice(0, 3).map((p) => clamp(number(p, 255), 0, 255));
  else if (m[1] === 'hsl') rgb = hslToRgb(hue(parts[0]), clamp(number(parts[1].replace(/%?$/, '%'), 1), 0, 1), clamp(number(parts[2].replace(/%?$/, '%'), 1), 0, 1));
  else {
    const L = clamp(number(parts[0], 1), 0, 1);
    const lab = m[1] === 'oklab'
      ? [L, number(parts[1], 0.4), number(parts[2], 0.4)]
      : (() => { const C = Math.max(0, number(parts[1], 0.4)); const H = (hue(parts[2]) * Math.PI) / 180; return [L, C * Math.cos(H), C * Math.sin(H)]; })();
    const lin = oklabToLinearSrgb(lab);
    if (![...lin, alpha].every(Number.isFinite)) return null;
    rgb = lin.map((c) => Math.round(clamp(fromLinear(c), 0, 255)));
    if (lin.some((c) => c < -0.001 || c > 1.001)) return { rgb, alpha, outOfGamut: true };
  }
  if (![...rgb, alpha].every(Number.isFinite)) return null;
  // A screen paints 8 bits a channel: measure what it paints, not the fraction written (hex is already whole).
  return { rgb: rgb.map(Math.round), alpha: Math.round(alpha * 255) / 255 };
}

// ---------- CSS custom properties, per theme ----------

/** Removes comments. `//` starts a comment only in preprocessor files, and never inside url() or a string. */
function stripComments(css, lineComments) {
  let out = '';
  for (let i = 0; i < css.length;) {
    const c = css[i];
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < css.length && css[j] !== c && css[j] !== '\n') j += css[j] === '\\' ? 2 : 1;
      out += css.slice(i, j + 1); i = j + 1;
    } else if (/^url\(/i.test(css.slice(i, i + 4))) {
      const end = css.indexOf(')', i);
      const j = end === -1 ? css.length : end + 1;
      out += css.slice(i, j); i = j;
    } else if (css.startsWith('/*', i)) {
      const end = css.indexOf('*/', i + 2);
      i = end === -1 ? css.length : end + 2;
    } else if (lineComments && css.startsWith('//', i)) {
      const end = css.indexOf('\n', i);
      i = end === -1 ? css.length : end;
    } else { out += c; i += 1; }
  }
  return out;
}

/** Custom properties with where they were declared. */
export const extractTokens = (css, opts) => extractDeclarations(css, opts).filter((d) => d.name.startsWith('--'));

/** The selector of a nested rule. A parent with several parts goes in `:is()`, as the CSS Nesting module reads it. */
function within(parent, inner) {
  const outer = splitTop(parent).length > 1 ? `:is(${parent})` : parent;
  return splitTop(inner).map((part) => (part.includes('&') ? part.replaceAll('&', outer) : `${outer} ${part}`)).join(', ');
}

/**
 * Every declaration with the selector and the at-rule conditions around it.
 * With `lines`, each one also has the line it starts on. Comments that span lines must be blanked before, or they shift it.
 * With `nest`, a rule inside a rule gets its whole selector: `.a { &:hover {} .b {} }` gives `.a:hover` and `.a .b`.
 * @returns {{selector:string, conditions:string[], name:string, value:string, important?:true, line?:number}[]}
 */
export function extractDeclarations(css, { lineComments = false, lines = false, nest = false } = {}) {
  const out = [];
  const stack = []; // preludes of the open blocks
  let buf = '';
  let depth = 0; // parentheses, so that `;` inside url(data:...) does not end a declaration
  let quote = null;
  let line = 1;
  let began = 0; // the line of the first character of this declaration; 0 before it
  const declare = () => {
    const m = /^\s*(-{0,2}[a-zA-Z_][a-zA-Z0-9_-]*)\s*:\s*([\s\S]+?)\s*$/.exec(buf);
    if (m) {
      const conditions = [];
      let selector = '';
      for (const p of stack) {
        const at = /^@([\w-]+)\s*([\s\S]*)$/.exec(p);
        if (!at) selector = nest && selector ? within(selector, p) : p;
        else if (at[1] === 'theme') selector = ':root'; // Tailwind CSS 4 writes its tokens in @theme
        else if (at[1] !== 'layer') conditions.push(at[1] === 'media' ? at[2].trim() : `@${at[1]} ${at[2].trim()}`);
      }
      out.push({ selector, conditions, name: m[1], value: m[2].replace(/\s*!important$/i, ''), ...(/!important$/i.test(m[2]) ? { important: true } : {}), ...(lines ? { line: began } : {}) });
    }
    buf = '';
    began = 0;
  };
  for (const c of stripComments(css, lineComments)) {
    if (!began && c.trim()) began = line;
    if (c === '\n') line += 1;
    if (quote) { buf += c; if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'") { quote = c; buf += c; continue; }
    if (c === '(') depth += 1;
    if (c === ')') depth = Math.max(0, depth - 1);
    if (depth === 0 && c === '{') { stack.push(buf.trim().replace(/\s+/g, ' ')); buf = ''; began = 0; }
    else if (depth === 0 && c === '}') { declare(); stack.pop(); began = 0; }
    else if (depth === 0 && c === ';') declare();
    else buf += c;
  }
  return out;
}

/**
 * Theme of one selector. ':root' is 'default'; "[data-theme='dark']", "[data-bs-theme=dark]", '.dark' and
 * 'html.theme-dark' name a theme; a component or anything else is null and is listed, never dropped in silence.
 */
function themeOf(selector) {
  const s = selector.replace(/:not\([^()]*\)/g, '').trim(); // an exclusion says which theme it is not
  const attr = /\[data-[a-z-]*(?:theme|mode|scheme)[a-z-]*=['"]?([a-z0-9_-]+)['"]?\]/i.exec(s);
  if (attr) return attr[1];
  const cls = /^(?:html|:root)?\.((?:theme|mode)-[a-z0-9_-]+|dark|light|hc|high-contrast)$/i.exec(s);
  if (cls) return cls[1];
  return /^(:root|html|:host|\*?:where\(:root\))$/.test(s) ? 'default' : null;
}

/** Splits on commas that are not inside parentheses or brackets. */
function splitTop(text) {
  const out = [''];
  let depth = 0;
  for (const c of text) {
    if ('(['.includes(c)) depth += 1;
    if (')]'.includes(c)) depth -= 1;
    if (c === ',' && depth === 0) out.push(''); else out[out.length - 1] += c;
  }
  return out.map((s) => s.trim()).filter(Boolean);
}

/** @returns {{themes: Map<string, Map<string,string>>, own: Map<string, Set<string>>, ignored: string[]}} resolved inputs per theme, what each one sets itself, and the scopes left out */
export function buildThemes(declarations) {
  const placed = declarations.flatMap((d) => splitTop(d.selector)
    .map((sel) => ({ ...d, theme: themeOf(sel) }))
    .filter((d2) => d2.theme));
  const ignored = [...new Set(declarations.filter((d) => !splitTop(d.selector).some(themeOf) && parseCssColor(d.value)).map((d) => d.selector))];
  const base = new Map();
  for (const d of placed) if (d.theme === 'default' && d.conditions.length === 0) base.set(d.name, d.value);
  const themes = new Map([['default', base]]);
  const own = new Map([['default', new Set(base.keys())]]);
  for (const d of placed) {
    if (d.theme === 'default' && d.conditions.length === 0) continue;
    const name = [...(d.theme === 'default' ? [] : [d.theme]), ...d.conditions].join(' ');
    if (!themes.has(name)) { themes.set(name, new Map(base)); own.set(name, new Set()); }
    themes.get(name).set(d.name, d.value);
    own.get(name).add(d.name);
  }
  const scopes = new Map();
  for (const d of declarations) {
    if (d.conditions.length || splitTop(d.selector).some(themeOf)) continue;
    if (!scopes.has(d.selector)) scopes.set(d.selector, new Map());
    scopes.get(d.selector).set(d.name, d.value);
  }
  return { themes, own, ignored, scopes };
}

/**
 * A scope that is not a theme (`.card { --fg: #fff }`) but sets a token of a pair, as one more theme built on
 * the default one. Without it a component could put white text on white and the run would still pass.
 */
export function scopedThemes({ themes, scopes }, pairs) {
  const used = new Set(pairs.flatMap((p) => [p.foreground, p.background, p.over].filter(Boolean)));
  return [...(scopes ?? new Map())].filter(([, set]) => [...set.keys()].some((t) => used.has(t)))
    .map(([selector, set]) => [`scope ${selector}`, new Map([...themes.get('default'), ...set])]);
}

/** Resolve var() chains within a theme. Depth-capped so cycles cannot hang the run. */
export function resolve(tokens, name, depth = 0) {
  if (depth > 10) return { error: `reference depth > 10 starting at ${name}` };
  const raw = tokens.get(name);
  if (raw === undefined) return { error: `undefined token ${name}` };
  return resolveValue(tokens, raw.trim(), depth);
}

function resolveValue(tokens, v, depth) {
  const m = /^var\(([\s\S]*)\)$/.exec(v);
  if (!m) return { value: v, depth };
  const [ref, ...rest] = splitTop(m[1]);
  const next = resolve(tokens, ref, depth + 1);
  if (!next.error || rest.length === 0) return next;
  return resolveValue(tokens, rest.join(', '), depth + 1);
}

// ---------- measuring ----------

/** Contrast of one pair in one theme, or the reason it could not be measured. */
export function measurePair(tokens, pair) {
  const read = (name) => {
    const r = resolve(tokens, name);
    if (r.error) return r;
    const colour = parseCssColor(r.value);
    if (!colour) return { error: `cannot read the colour of ${name}: ${r.value}` };
    if (colour.outOfGamut) return { error: `${name} is outside sRGB (${r.value}): its contrast depends on the screen` };
    return colour;
  };
  const bg = read(pair.background);
  if (bg.error) return bg;
  const fg = read(pair.foreground);
  if (fg.error) return fg;
  let under = bg.rgb;
  if (bg.alpha < 1) {
    if (!pair.over) return { error: `${pair.background} is translucent: name the opaque token under it as "over"` };
    const over = read(pair.over);
    if (over.error) return over;
    if (over.alpha < 1) return { error: `${pair.over} is translucent too: "over" must be opaque` };
    under = composite(bg.rgb, bg.alpha, over.rgb);
  }
  return { ratio: contrastRatio(fg.alpha < 1 ? composite(fg.rgb, fg.alpha, under) : fg.rgb, under) };
}

const matches = (patterns) => (n) => patterns.some((p) => (p.endsWith('*') ? n.startsWith(p.slice(0, -1)) : n === p));

/**
 * Theme tokens the default theme sets and another theme does not. Theme tokens are the names that match
 * "themeTokens" in the manifest (default `--color-*`): primitives stay out, because a theme swaps roles.
 */
export function missingTokens({ own }, independent = [], themeTokens = ['--color-*']) {
  const free = matches(independent);
  const base = [...own.get('default')].filter((n) => matches(themeTokens)(n) && !free(n));
  return [...own].filter(([t]) => t !== 'default')
    .map(([theme, names]) => ({ theme, missing: base.filter((n) => !names.has(n)) }));
}

/**
 * A person's decision to lower a limit: who, when (YYYY-MM-DD) and why. Without it a lower limit is not used,
 * because a copied manifest with a leftover "min" would turn the gate off without anyone deciding it.
 */
export function readLowering(record, today = new Date()) {
  if (!record || typeof record !== 'object') return null;
  const text = (v) => (typeof v === 'string' ? v.trim() : '');
  const person = text(record.person);
  const reason = text(record.reason);
  const date = text(record.date);
  const day = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00Z`) : null;
  const realDay = day && !Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === date && day <= today;
  const realPerson = /\p{L}.*\p{L}/u.test(person) && !/^(tbd|todo|n\/?a|none|unknown|someone|me|xxx?)$/i.test(person);
  const realReason = reason.split(/\s+/).filter((w) => /\p{L}/u.test(w)).length >= 3;
  return realPerson && realDay && realReason ? { person, date, reason } : null;
}

export const describeLowering = (record) => `by ${record.person} on ${record.date}: ${record.reason}`;

/** Every pair of the manifest in every theme, as pass, fail or not-measured. A limit may be raised freely. */
export function measureAll(themes, manifest) {
  const thresholds = { ...DEFAULT_THRESHOLDS, ...(manifest.thresholds ?? {}) };
  return [...themes].flatMap(([theme, tokens]) => manifest.pairs.map((pair) => {
    const kind = pair.kind ?? 'text';
    const min = manifest.themeThresholds?.[theme]?.[kind] ?? pair.min ?? thresholds[kind];
    const row = { theme, foreground: pair.foreground, background: pair.background, kind };
    if (typeof min !== 'number') return { ...row, status: 'not-measured', reason: `unknown pair kind "${kind}"` };
    const standard = DEFAULT_THRESHOLDS[kind];
    const lowered = standard !== undefined && min < standard;
    const record = lowered ? readLowering(pair.loweredBy ?? manifest.loweredBy) : null;
    if (lowered && !record) return { ...row, status: 'not-measured', reason: `the minimum ${min}:1 is below the ${standard}:1 of ${SC[kind]}; a lower minimum needs "loweredBy": { "person": a name, "date": a past YYYY-MM-DD, "reason": at least three words }` };
    const m = measurePair(tokens, pair);
    if (m.error) return { ...row, status: 'not-measured', reason: m.error };
    return { ...row, ratio: m.ratio, min, status: m.ratio >= min ? 'pass' : 'fail', standard: SC[kind] ?? kind, ...(record ? { lowered: { from: standard, record } } : {}) };
  }));
}

/** The line that says a limit was lowered, printed on every run so that it stays visible. */
export const describeLowered = (r) => `LOWERED  [${r.theme}] ${r.foreground} on ${r.background}: ${r.min}:1 instead of ${r.lowered.from}:1, ${describeLowering(r.lowered.record)}`;

/** One line for a result that did not pass. */
export const describeResult = (r) => (r.status === 'fail'
  ? `FAIL  [${r.theme}] ${r.foreground} on ${r.background}: ${showRatio(r.ratio)}:1 is below ${r.min}:1  [${r.standard}]`
  : `NOT MEASURED  [${r.theme}] ${r.foreground} on ${r.background}: ${r.reason}`);

// ---------- main ----------

const USAGE = 'usage: check-token-contrast.mjs <tokens.css> [more.css ...] [--manifest tokens.manifest.json] [--theme dark] [--complete] [--json report.json]';

function parseArgs(args) {
  const opts = { files: [], manifest: null, theme: null, json: null, complete: false };
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--complete') opts.complete = true;
    else if (['--manifest', '--theme', '--json'].includes(a)) {
      if (args[i + 1] === undefined) throw new Error(`${a} needs a value`);
      opts[a.slice(2)] = args[i += 1];
    } else if (a.startsWith('--')) throw new Error(`unknown option ${a}`);
    else opts.files.push(a);
  }
  if (opts.files.length === 0) throw new Error(USAGE);
  return opts;
}

/** Themes of one or more stylesheets, merged in the order given. */
export function readThemes(files) {
  return buildThemes(readDeclarations(files).filter((d) => d.name.startsWith('--')));
}

/** Every declaration of one or more stylesheets, in the order given. */
export function readDeclarations(files) {
  return files.flatMap((f) => extractDeclarations(readFileSync(f, 'utf8'), { lineComments: ['.scss', '.less', '.sass'].includes(extname(f)) }));
}

function load(opts) {
  const built = readThemes(opts.files);
  const candidates = opts.manifest ? [opts.manifest] : opts.files.map((p) => join(dirname(p), 'tokens.manifest.json'));
  const found = candidates.find((c) => existsSync(c));
  if (!found) throw new Error('No manifest found. Create tokens.manifest.json next to your tokens file; see references/contrast-validation.md for the format.');
  const manifest = JSON.parse(readFileSync(found, 'utf8'));
  if (!Array.isArray(manifest.pairs) || manifest.pairs.length === 0) throw new Error(`${found} declares no pairs, so there is nothing to measure`);
  if (opts.theme && !built.themes.has(opts.theme)) throw new Error(`no theme "${opts.theme}"; found: ${[...built.themes.keys()].join(', ')}`);
  return { built, manifest };
}

/**
 * A name from a stylesheet or a manifest cannot start a line of its own, nor hide text. This file is copied alone
 * into projects (references/contrast-validation.md), so it does not import the `visibleLine` of lib/printable.mjs.
 */
const visible = (line) => String(line).replace(/[\p{Cc}\p{Cf}\p{Cs}\u2028\u2029\u115f\u1160\u2800\u3164\uffa0]/gu, (c) => `\\u{${c.codePointAt(0).toString(16)}}`);

function main(argv) {
  const [say, complain] = ['log', 'error'].map((to) => (line) => console[to](visible(line)));
  let opts;
  let input;
  try {
    opts = parseArgs(argv.slice(2));
    input = load(opts);
  } catch (e) {
    complain(`could not measure: ${e.message}`);
    return 2;
  }
  const { built, manifest } = input;
  const themes = opts.theme ? new Map([[opts.theme, built.themes.get(opts.theme)]]) : new Map([...built.themes, ...scopedThemes(built, manifest.pairs)]);
  const results = measureAll(themes, manifest);
  const themeTokens = manifest.themeTokens ?? ['--color-*'];
  const gaps = opts.complete ? missingTokens(built, manifest.themeIndependent, themeTokens) : [];
  const noThemes = opts.complete && gaps.length === 0;
  const noTokens = opts.complete && ![...built.own.get('default')].some(matches(themeTokens));

  for (const r of results) if (r.status !== 'pass') complain(describeResult(r));
  for (const r of results) if (r.lowered) say(describeLowered(r));
  for (const g of gaps) if (g.missing.length) complain(`MISSING  [${g.theme}] does not set ${g.missing.join(' ')}`);
  if (noThemes) complain('NOT MEASURED  --complete: there is only one theme, so there is nothing to compare');
  if (noTokens) complain(`NOT MEASURED  --complete: no token matches ${themeTokens.join(' ')}; name your theme tokens in "themeTokens" in the manifest`);

  const count = (s) => results.filter((r) => r.status === s).length;
  say(`themes: ${[...themes.keys()].join(', ')}`);
  if (built.ignored.length) say(`not read as a theme: ${built.ignored.join(', ')}`);
  say(`pairs checked: ${results.length} | pass: ${count('pass')} | fail: ${count('fail')} | not measured: ${count('not-measured')}`);
  if (opts.json) {
    writeFileSync(opts.json, JSON.stringify({ generatedFrom: opts.files, results, ...(opts.complete ? { missing: gaps } : {}) }, null, 2));
    say(`report written to ${opts.json}`);
  }
  if (count('fail') > 0 || gaps.some((g) => g.missing.length)) return 1;
  return count('not-measured') > 0 || noThemes || noTokens ? 2 : 0;
}

/** True when this file is the program being run, also through a link or from a path with spaces. */
export function isMain(metaUrl) {
  try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(metaUrl)); } catch { return false; }
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv);
