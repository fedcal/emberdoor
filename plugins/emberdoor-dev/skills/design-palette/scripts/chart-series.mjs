#!/usr/bin/env node
// Emberdoor: colours for the series of a chart, measured, or a check of the ones a chart has.
// Apache-2.0. Node >= 22, standard library only.
//
// Usage:
//   node chart-series.mjs --seed '#0b5fff' --count 5 [--type categorical|sequential|diverging] [--other '#b3261e']
//        [--surface '#ffffff'] [--separation 0.08]
//   node chart-series.mjs --check '#0b5fff,#a05a00,...' [--surface '#ffffff']
//
// Categories: each colour reaches 3:1 on the plot surface (WCAG 2.2 SC 1.4.11) and every two are as far apart as
// check-palette.mjs asks of two states, for typical vision and three simulated deficiencies.
// Scales: lightness changes in one direction, in each arm, for each of the same four visions.
//
// Exit codes: 0 made or clean, 1 findings (also: more series than can be told apart), 2 could not start.

import process from 'node:process';
import { contrastRatio, isMain, parseCssColor, showRatio } from '../../design-tokens/scripts/check-token-contrast.mjs';
import { DEFAULT_SEPARATION } from './check-palette.mjs';
import { fromOklch, labDistance, seenLab, toHex, toOklch, VISIONS } from './palette-color.mjs';
import { flat } from '../../../lib/printable.mjs';

const EDGE = 3;
const rgbOf = (hex) => parseCssColor(hex).rgb;
const ratio = (a, b) => contrastRatio(rgbOf(a), rgbOf(b));
const seen = (hex) => VISIONS.map((v) => seenLab(hex, v));
const gap = (a, b) => Math.min(...a.map((lab, i) => labDistance(lab, b[i])));
const OTHER_WAYS = 'Other ways to tell more apart: write the name at the end of each line (a direct label), give fills a pattern and lines a dash or a marker, or draw small multiples, one panel for each series.';

/** The seed when it can be seen on the surface, else the same hue at the nearest lightness that can. */
function visible(seed, surface) {
  if (ratio(seed, surface) >= EDGE) return seed;
  const lch = toOklch(seed);
  const away = ratio('#ffffff', surface) > ratio('#000000', surface) ? 1 : -1;
  for (let l = lch.l; l > 0 && l < 1; l += away * 0.005) { const { hex } = fromOklch({ ...lch, l }); if (ratio(hex, surface) >= EDGE) return hex; }
  return away > 0 ? '#ffffff' : '#000000';
}

/** Colours that may be a series. Clear ones of middle lightness are tried first; muddy and very dark ones only when those run out. */
const CLEAR = { light: [0.44, 0.8], strength: [0.12, 0.17] };
const ANY = { light: [0.3, 0.92], strength: [0.06, 0.11, 0.16] };
function pool(surface, { light: [low, high], strength }) {
  const out = new Set();
  for (let l = low; l <= high; l += 0.04) for (let h = 0; h < 360; h += 12) for (const c of strength) out.add(fromOklch({ l, c, h }).hex);
  return [...out].filter((hex) => ratio(hex, surface) >= EDGE).map((hex) => ({ hex, seen: seen(hex) }));
}

/**
 * Farthest first: each new colour is the one whose nearest neighbour, in the vision that sees them closest, is
 * farthest away. Stops when no colour is `min` away from all the others. It is a search, not a proof of the most.
 */
function farthest(first, surface, { min, most }, kind) {
  const picked = [{ hex: first, seen: seen(first) }];
  let rest = pool(surface, kind).map((c) => ({ ...c, near: gap(c.seen, picked[0].seen) }));
  while (picked.length < most) {
    const next = rest.reduce((best, c) => (c.near > (best?.near ?? 0) ? c : best), null);
    if (!next || next.near < min) break;
    picked.push(next);
    rest = rest.map((c) => ({ ...c, near: Math.min(c.near, gap(c.seen, next.seen)) }));
  }
  return picked.map((c) => c.hex);
}
export function categories(first, surface, { min = DEFAULT_SEPARATION, most = 40 } = {}) {
  const clear = farthest(first, surface, { min, most }, CLEAR);
  if (clear.length >= most) return clear;
  const any = farthest(first, surface, { min, most }, ANY);
  return any.length > clear.length ? any : clear;
}

/** From near the surface to the far end, in even steps of lightness, `count` colours of one hue. */
export function scale(seed, surface, count) {
  const { c, h } = toOklch(seed);
  const onLight = toOklch(surface).l > 0.5;
  const [near, far] = onLight ? [0.93, 0.38] : [0.27, 0.76]; // a farther end would leave a screen no room for the hue
  return Array.from({ length: count }, (_, i) => {
    const t = count === 1 ? 1 : i / (count - 1);
    return fromOklch({ l: near + (far - near) * t, c: c * (0.25 + 0.75 * t), h }).hex;
  });
}

const oneWay = (values) => { const steps = values.slice(1).map((v, i) => v - values[i]); return steps.every((d) => d > 0) || steps.every((d) => d < 0); };
/** The visions in which the lightness of these colours does not go one way. */
export const turns = (colours) => VISIONS.filter((v) => !oneWay(colours.map((c) => seenLab(c, v)[0])));

function checkCategories(colours, surface, min) {
  const faint = colours.filter((c) => ratio(c, surface) < EDGE).map((c) => `FAIL  ${c} reaches ${showRatio(ratio(c, surface))}:1 on ${surface}, needs ${EDGE}:1  [WCAG 2.2 SC 1.4.11 Non-text Contrast (AA)]`);
  const close = colours.flatMap((a, i) => colours.slice(i + 1).flatMap((b) => VISIONS.map((v, k) => ({ a, b, v, d: labDistance(seen(a)[k], seen(b)[k]) })))).filter((x) => x.d < min)
    .map((x) => `TOO CLOSE  ${x.a} and ${x.b}, ${x.v === 'typical' ? 'typical vision' : `simulated ${x.v} vision`}: ${x.d.toFixed(3)} is below ${min}`);
  return [...faint, ...close];
}

function opaque(value, what) {
  const c = parseCssColor((value ?? '').trim());
  if (!c || c.alpha < 1 || c.outOfGamut) throw new Error(`${what} "${value ?? ''}" is not an opaque sRGB colour`);
  return toHex(c.rgb);
}
const NAMES = ['--seed', '--other', '--count', '--type', '--surface', '--separation', '--check'];
function parseArgs(args) {
  const o = { '--type': 'categorical', '--surface': '#ffffff', '--separation': String(DEFAULT_SEPARATION) };
  for (let i = 0; i < args.length; i += 2) {
    if (!NAMES.includes(args[i])) throw new Error(`unknown option ${args[i]}`);
    if (args[i + 1] === undefined) throw new Error(`${args[i]} needs a value`);
    o[args[i]] = args[i + 1];
  }
  const surface = opaque(o['--surface'], '--surface');
  const min = Number(o['--separation']);
  if (!(min >= DEFAULT_SEPARATION)) throw new Error(`--separation may be raised above Emberdoor's default ${DEFAULT_SEPARATION}, not lowered`);
  if (o['--check'] !== undefined) {
    const list = o['--check'].split(/,(?![^(]*\))/).map((c) => opaque(c, '--check'));
    if (list.length < 2) throw new Error('--check needs two colours or more');
    return { surface, min, check: list };
  }
  const count = Number(o['--count']);
  const type = o['--type'];
  if (!['categorical', 'sequential', 'diverging'].includes(type)) throw new Error('--type is categorical, sequential or diverging');
  if (!Number.isInteger(count) || count < 1 || count > 100) throw new Error('--count is a whole number from 1 to 100');
  if (type === 'diverging' && (count % 2 === 0 || count < 3)) throw new Error('a diverging scale has a middle: --count is an odd number from 3');
  return { surface, min, count, type, seed: opaque(o['--seed'], '--seed'), other: type === 'diverging' ? opaque(o['--other'], '--other') : null };
}

const LIMIT = 'The deficiencies are simulated with models (protan and deutan: Machado et al. 2009; tritan: Brettel et al. 1997). Colour is not the only cue: name each series where it is drawn (SC 1.4.1).';

function make({ seed, other, count, type, surface, min }) {
  if (type === 'categorical') {
    const first = visible(seed, surface);
    const notes = first === seed ? [] : [`ADAPTED  the seed ${seed} reaches ${showRatio(ratio(seed, surface))}:1 on ${surface} and a series needs ${EDGE}:1; the first series is ${first}`];
    const most = categories(first, surface, { min, most: count });
    if (most.length < count) return { notes, findings: [`FINDING  ${count} series cannot be told apart by colour here: this search reaches ${most.length} on ${surface}`, OTHER_WAYS] };
    const colours = most.slice(0, count);
    return { notes, colours, findings: checkCategories(colours, surface, min) };
  }
  if (type === 'sequential') {
    const colours = scale(seed, surface, count);
    return { notes: [], colours, findings: count < 2 ? [] : turns(colours).map((v) => `FINDING  lightness turns back for ${v} vision: use fewer steps or another hue`) };
  }
  const half = (count + 1) / 2;
  const [a, b] = [scale(seed, surface, half), scale(other, surface, half)];
  const middle = fromOklch({ l: toOklch(a[0]).l + (toOklch(surface).l > 0.5 ? 0.02 : -0.02), c: 0, h: 0 }).hex;
  const colours = [...a.slice(1).reverse(), middle, ...b.slice(1)];
  const ends = VISIONS.filter((_, k) => labDistance(seen(colours[0])[k], seen(colours.at(-1))[k]) < min);
  return { notes: [], colours, findings: [
    ...[colours.slice(0, half), colours.slice(half - 1)].flatMap(turns).map((v) => `FINDING  lightness turns back in one arm for ${v} vision`),
    ...(ends.length ? [`FINDING  the two ends look alike for ${ends.join(', ')} vision: choose hues farther apart`] : []),
  ] };
}

function main(argv) {
  try {
    const o = parseArgs(argv.slice(2));
    const r = o.check ? { notes: [], colours: o.check, findings: checkCategories(o.check, o.surface, o.min) } : make(o);
    r.notes.forEach((l) => console.log(flat(l)));
    if (r.colours && !r.findings.length) console.log(flat(`series  ${r.colours.join(' ')}`));
    r.findings.forEach((l) => console.error(flat(l)));
    if (o.type === 'sequential' || o.type === 'diverging') console.log('The pale steps are under 3:1 on the surface by design: draw a border around the area, and write the values.');
    console.log(flat(LIMIT));
    return r.findings.length ? 1 : 0;
  } catch (e) {
    console.error(flat(`could not start: ${e.message}`));
    return 2;
  }
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv);
