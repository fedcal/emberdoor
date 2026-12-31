#!/usr/bin/env node
// Emberdoor: writes four colour variants of a logo in SVG: for light surfaces, for dark surfaces, in one dark
// ink and in one light ink. Apache-2.0. Node >= 22, standard library only. The original file is never written.
//
// Usage:
//   node recolour-logo.mjs <logo.svg> --out <folder> [--tokens palette.css | --light '#ffffff' --dark '#14161c']
//        [--ink-dark '#111111'] [--ink-light '#ffffff'] [--cutout '#ffffff,...' | --cutout none]
//
// A colour that reaches 3:1 on the surface is kept. One that does not changes its lightness, not its hue. WCAG 2.2
// SC 1.4.3 asks no contrast of a logotype, so a low value is a WARNING and never a failure.
//
// `--cutout` names the colours that are holes: white letters on a blue badge. In one ink they must become real
// holes, or the badge is a blot. A script cannot tell a hole from a second colour, so it asks.
//
// Exit codes: 0 four variants, complete; 2 something was not recoloured or not decided, or nothing could be read.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import {
  contrastRatio, isMain, parseCssColor, readThemes, resolve, showRatio,
} from '../../design-tokens/scripts/check-token-contrast.mjs';
import { fromOklch, toHex, toOklch } from './palette-color.mjs';
import { flat } from '../../../lib/printable.mjs';

const STAMP = '<!-- Made by Emberdoor recolour-logo from ';
const ENOUGH = 3; // the 3:1 of SC 1.4.11, used here as a goal and not as a requirement
const PAINT = new Set(['fill', 'stroke', 'color']);
const OTHER_PAINT = /^(stop-color|flood-color|lighting-color)$/;
const SHAPES = new Set(['path', 'rect', 'circle', 'ellipse', 'polygon', 'polyline', 'text', 'use']);
/** Parts whose colours are left as they are. Those with a name are told; the colours of a mask are light and dark, not paint. */
const LEFT = { lineargradient: 'gradient', radialgradient: 'gradient', pattern: 'pattern', image: 'embedded picture', foreignobject: 'embedded HTML', filter: 'filter', mask: null, clippath: null };
const ratio = (a, b) => contrastRatio(parseCssColor(a).rgb, parseCssColor(b).rgb);

/** The file as text, comments and tags. A `>` inside a quoted value does not end a tag. */
export function tokens(svg) {
  const out = [];
  let at = 0;
  const upTo = (end, kind) => { out.push({ kind, text: svg.slice(at, end) }); at = end; };
  while (at < svg.length) {
    if (svg[at] !== '<') { const next = svg.indexOf('<', at); upTo(next < 0 ? svg.length : next, 'text'); continue; }
    const special = [['<!--', '-->'], ['<![CDATA[', ']]>'], ['<?', '?>']].find(([open]) => svg.startsWith(open, at));
    if (special) { const end = svg.indexOf(special[1], at); upTo(end < 0 ? svg.length : end + special[1].length, special[0] === '<![CDATA[' ? 'text' : 'other'); continue; }
    let end = at + 1;
    let quote = null;
    for (; end < svg.length && (quote || svg[end] !== '>'); end += 1) {
      if (quote) { if (svg[end] === quote) quote = null; } else if (svg[end] === '"' || svg[end] === "'") quote = svg[end];
    }
    if (end >= svg.length) throw new Error('a tag of the SVG does not end');
    upTo(end + 1, svg[at + 1] === '!' ? 'other' : 'tag');
  }
  return out;
}

const ATTRIBUTE = /([\w:-]+)(\s*=\s*)("[^"]*"|'[^']*')/g;
const nameOf = (tag) => /^<\/?([\w:-]+)/.exec(tag)?.[1].toLowerCase().replace(/^svg:/, '') ?? '';
const attribute = (tag, name) => [...tag.matchAll(ATTRIBUTE)].find((m) => m[1].toLowerCase() === name)?.[3].slice(1, -1);
const inStyle = (style, change) => style.replace(/([\w-]+)(\s*:\s*)([^;{}]+)/g, (all, name, sep, value) => { const v = change(name.toLowerCase(), value.trim()); return v === null ? all : `${name}${sep}${v}`; });

/** The tag with each paint passed through `change(name, value)`; null keeps it. */
function repaint(tag, change) {
  return tag.replace(ATTRIBUTE, (all, name, eq, quoted) => {
    const [q, value] = [quoted[0], quoted.slice(1, -1)];
    if (name.toLowerCase() === 'style') return `${name}${eq}${q}${inStyle(value, change)}${q}`;
    const v = change(name.toLowerCase(), value.trim());
    return v === null ? all : `${name}${eq}${q}${v}${q}`;
  });
}

const matches = (rule, tag) => rule.split(',').some((one) => {
  const m = /^\s*([\w-]*)([.#]?)([\w-]*)\s*$/.exec(one);
  if (!m) return false;
  const attr = m[2] === '#' ? attribute(tag, 'id') : attribute(tag, 'class');
  return (!m[1] || m[1].toLowerCase() === nameOf(tag)) && (!m[3] || (attr ?? '').split(/\s+/).includes(m[3]));
});

/**
 * Walks the drawing once. `change(name, value)` answers a new paint or null, `left(what)` hears of what is not touched.
 * Gives the new text and whether some shape has no fill at all, which SVG paints black.
 */
function walk(svg, { change, left = () => {} }) {
  const list = tokens(svg);
  const css = list.map((t, i) => (t.kind === 'text' && nameOf(list[i - 1]?.text ?? '') === 'style' ? t.text : '')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  const filling = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /(^|[;\s])fill\s*:/.test(m[2])).map((m) => m[1]);
  const open = []; // { name, filled, shut }
  let implicit = false;
  const parts = list.map((t) => {
    const top = open.at(-1);
    if (t.kind === 'text') return top?.name === 'style' && !top.shut ? inStyle(t.text, change) : t.text;
    if (t.kind !== 'tag') return t.text;
    const name = nameOf(t.text);
    if (t.text.startsWith('</')) { while (open.length && open.pop().name !== name); return t.text; }
    const special = Object.hasOwn(LEFT, name);
    if (special && LEFT[name] && !top?.shut) left(`${LEFT[name]}${attribute(t.text, 'id') ? ` "${attribute(t.text, 'id')}"` : ''}`);
    const shut = Boolean(top?.shut) || special;
    const filled = Boolean(top?.filled) || attribute(t.text, 'fill') !== undefined || /(^|;)\s*fill\s*:/.test(attribute(t.text, 'style') ?? '') || filling.some((rule) => matches(rule, t.text));
    if (!shut && SHAPES.has(name) && !filled) implicit = true;
    if (!/\/>$/.test(t.text)) open.push({ name, filled, shut });
    return shut ? t.text : repaint(t.text, change);
  });
  return { parts, text: parts.join(''), implicit };
}

/** One paint: a colour as '#rrggbb', '' for what is no colour of its own (none, inherit, a reference), or null when it cannot be read. */
function paintOf(name, value) {
  if (!PAINT.has(name)) return OTHER_PAINT.test(name) ? null : undefined;
  if (/^(none|inherit|transparent|context-(fill|stroke)|unset)$/i.test(value) || /^url\(/i.test(value)) return '';
  if (/^currentcolor$/i.test(value)) return '#000000';
  const c = parseCssColor(value);
  return c && !c.outOfGamut && c.alpha === 1 ? toHex(c.rgb) : null;
}

/** Colours of the logo in the order met, and everything that will not be recoloured. */
export function readLogo(svg) {
  const colours = [];
  const left = [];
  const say = (what) => { if (!left.includes(what)) left.push(what); };
  const add = (hex) => { if (!colours.includes(hex)) colours.push(hex); };
  const { implicit } = walk(svg, {
    left: say,
    change: (name, value) => { const hex = paintOf(name, value); if (hex) add(hex); else if (hex === null) say(`colour "${value.slice(0, 60)}"`); return null; },
  });
  if (implicit) add('#000000');
  if (/<!ENTITY/i.test(svg)) say('colours written through an XML entity');
  if (/<animate[\s>]|<set[\s>]/i.test(svg)) say('animated colours');
  return { colours, left, implicit };
}

/** The colour itself when it stands out on the surface; else the same hue at the nearest lightness that does. */
export function adapt(hex, surface, min = ENOUGH) {
  if (ratio(hex, surface) >= min) return hex;
  const lch = toOklch(hex);
  const away = ratio('#ffffff', surface) > ratio('#000000', surface) ? 1 : -1;
  for (let l = lch.l; l >= 0 && l <= 1; l += away * 0.005) {
    const next = fromOklch({ ...lch, l }).hex;
    if (ratio(next, surface) >= min) return next;
  }
  return away > 0 ? '#ffffff' : '#000000';
}

/** The drawing with each colour replaced by `map`. A shape with no fill gets one from the root. */
function paint(svg, { implicit }, map) {
  const { text } = walk(svg, { change: (name, value) => { const hex = paintOf(name, value); return hex ? map(hex) : null; } });
  return implicit ? text.replace(/<((?:svg:)?svg)\b/i, (all) => `${all} fill="${map('#000000')}"`) : text;
}

function boxOf(root) {
  const view = (attribute(root, 'viewbox') ?? '').trim().split(/[\s,]+/).map(Number);
  if (view.length === 4 && view.every(Number.isFinite)) return view;
  const size = ['width', 'height'].map((a) => parseFloat(attribute(root, a) ?? ''));
  return size.every((v) => v > 0) ? [0, 0, ...size] : null;
}

/** One ink with real holes: the drawing becomes a mask, white where there is ink and black where there is none. */
function punch(svg, logo, ink, holes) {
  const list = tokens(paint(svg, logo, (hex) => (holes.includes(hex) ? '#000000' : '#ffffff')));
  const start = list.findIndex((t) => t.kind === 'tag' && nameOf(t.text) === 'svg');
  const end = list.findLastIndex((t) => t.kind === 'tag' && /^<\/(svg:)?svg/i.test(t.text));
  const box = boxOf(list[start].text);
  if (!box || end < 0) throw new Error('the logo has neither a viewBox nor a width and height, so its holes cannot be cut');
  const [x, y, width, height] = box;
  const area = `x="${x}" y="${y}" width="${width}" height="${height}"`;
  const body = list.slice(start + 1, end).map((t) => t.text).join('');
  // The name of the mark stays outside: a screen reader does not read what is in a mask.
  const names = [...body.matchAll(/<(title|desc)\b[^>]*>[\s\S]*?<\/\1>/g)].slice(0, 2).map((m) => m[0]);
  const rest = names.reduce((s, name) => s.replace(name, ''), body);
  const head = list.slice(0, start + 1).map((t) => t.text).join('');
  return `${head}${names.join('')}<mask id="emberdoor-ink" maskUnits="userSpaceOnUse" ${area}>${rest}</mask><rect fill="${ink}" stroke="none" ${area} mask="url(#emberdoor-ink)"/>${list.slice(end).map((t) => t.text).join('')}`;
}

/** `{ files: { variant: svg }, notes, warnings, open }` for one logo. */
export function variants(svg, { light, dark, inkDark, inkLight, cutout }) {
  const logo = readLogo(svg);
  const holes = cutout ?? [];
  const strange = holes.filter((h) => !logo.colours.includes(h));
  if (strange.length) throw new Error(`--cutout ${strange.join(', ')}: the logo has ${logo.colours.join(', ') || 'no such colour'}`);
  const solid = logo.colours.filter((c) => !holes.includes(c));
  const plan = [['on-light', light, null], ['on-dark', dark, null], ['ink-dark', light, inkDark], ['ink-light', dark, inkLight]];
  const files = {};
  const notes = [];
  const warnings = [];
  for (const [variant, surface, ink] of plan) {
    const map = (hex) => (ink ?? (holes.includes(hex) ? hex : adapt(hex, surface)));
    files[variant] = ink && holes.length ? punch(svg, logo, ink, holes) : paint(svg, logo, map);
    if (!ink) for (const c of solid) if (map(c) !== c) notes.push(`CHANGED  ${variant}: ${c} -> ${map(c)}, to reach ${ENOUGH}:1 on ${surface}`);
    for (const shown of [...new Set(solid.map(map))]) {
      const r = ratio(shown, surface);
      notes.push(`contrast  ${variant} on ${surface}: ${showRatio(r)}:1 (${shown})`);
      if (r < ENOUGH) warnings.push(`${variant}: ${shown} reaches ${showRatio(r)}:1 on ${surface}. WCAG 2.2 SC 1.4.3 asks nothing of a logotype; people may still not see it`);
      if (!ink) for (const h of holes) if (ratio(shown, h) < ENOUGH) warnings.push(`${variant}: the cut-out ${h} reaches ${showRatio(ratio(shown, h))}:1 on ${shown}`);
    }
  }
  const open = logo.left.map((what) => `NOT RECOLOURED  ${what}: it is as in the original in every variant`);
  if (!logo.colours.length) open.push('NOT RECOLOURED  no colour was found in this file');
  if (cutout === null && logo.colours.length > 1) {
    const lightest = logo.colours.toSorted((a, b) => toOklch(b).l - toOklch(a).l)[0];
    open.push(`NOT DECIDED  ${logo.colours.length} colours become one ink (${logo.colours.join(', ')}). Shapes that lie on each other merge. Name the colours that are holes, perhaps ${lightest}, with --cutout '${lightest}', or say --cutout none`);
  }
  return { files, notes, warnings, open };
}

const OPTIONS = ['--out', '--tokens', '--light', '--dark', '--ink-dark', '--ink-light', '--cutout'];
function opaque(value, what) {
  const c = parseCssColor(value.trim());
  if (!c || c.alpha < 1 || c.outOfGamut) throw new Error(`${what} "${value}" is not an opaque sRGB colour`);
  return toHex(c.rgb);
}
function parseArgs(args) {
  const o = { '--light': '#ffffff', '--dark': '#14161c', '--ink-dark': '#111111', '--ink-light': '#ffffff' };
  let file = null;
  for (let i = 0; i < args.length; i += 1) {
    if (!args[i].startsWith('--')) { if (file) throw new Error('one logo at a time'); file = args[i]; continue; }
    if (!OPTIONS.includes(args[i])) throw new Error(`unknown option ${args[i]}`);
    if (args[i + 1] === undefined) throw new Error(`${args[i]} needs a value`);
    o[args[i]] = args[i += 1];
  }
  if (!file || !o['--out']) throw new Error("usage: recolour-logo.mjs <logo.svg> --out <folder> [--tokens palette.css] [--cutout '#ffffff' | --cutout none]");
  if (o['--tokens']) {
    const { themes } = readThemes([o['--tokens']]);
    for (const [option, names] of [['--light', ['light', 'default']], ['--dark', ['dark']]]) {
      const r = names.map((t) => themes.get(t)).filter(Boolean).map((t) => resolve(t, '--color-surface-default')).find((x) => !x.error);
      if (!r) throw new Error(`${o['--tokens']} has no --color-surface-default for ${names[0]}`);
      o[option] = r.value;
    }
  }
  const cutout = o['--cutout'] === undefined ? null : o['--cutout'] === 'none' ? [] : o['--cutout'].split(',').map((c) => opaque(c, '--cutout'));
  return { file, out: o['--out'], colours: { light: opaque(o['--light'], '--light'), dark: opaque(o['--dark'], '--dark'), inkDark: opaque(o['--ink-dark'], '--ink-dark'), inkLight: opaque(o['--ink-light'], '--ink-light'), cutout } };
}

function main(argv) {
  try {
    const { file, out, colours } = parseArgs(argv.slice(2));
    const svg = readFileSync(file, 'utf8');
    if (!/<(svg:)?svg[\s>]/i.test(svg.slice(0, 20_000))) throw new Error(`${file} is not an SVG. A raster picture cannot be recoloured: ask for the vector file`);
    const made = variants(svg, colours);
    const base = path.basename(file, path.extname(file));
    const targets = Object.entries(made.files).map(([variant, text]) => [path.join(out, `${base}-${variant}.svg`), text]);
    const strange = targets.map(([f]) => f).filter((f) => existsSync(f) && !readFileSync(f, 'utf8').includes(STAMP));
    if (strange.length) throw new Error(`${strange.join(', ')} exists and was not made by this script; nothing was written`);
    mkdirSync(out, { recursive: true });
    const source = path.basename(file).replace(/--/g, '-');
    for (const [f, text] of targets) { writeFileSync(f, `${text.trimEnd()}\n${STAMP}${source} -->\n`); console.log(flat(`written  ${f}`)); }
    made.notes.forEach((l) => console.log(flat(l)));
    made.warnings.forEach((l) => console.log(flat(`WARNING  ${l}`)));
    made.open.forEach((l) => console.error(flat(l)));
    console.log('Open the four files on their surfaces and look: a script does not see a drawing.');
    return made.open.length ? 2 : 0;
  } catch (e) {
    console.error(flat(`could not recolour: ${e.message}`));
    return 2;
  }
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv);
