// Emberdoor: builds a palette from one seed colour. Pure: no file, no clock, no random number.
// Apache-2.0. Node >= 22, standard library only.
//
// Every value is searched for against its requirement, so nothing is returned that the two checkers
// would reject without it being in `adaptations` or in the summary.

import { contrastRatio, parseCssColor } from '../../design-tokens/scripts/check-token-contrast.mjs';
import { fromOklch, toOklch, separation, seenLab, labDistance, VISIONS } from './palette-color.mjs';
import { checkPalette, DEFAULT_SEPARATION } from './check-palette.mjs';
import { toManifest, tokenMaps, STATE_TOKENS } from './palette-output.mjs';

export const THEMES = ['light', 'dark', 'hc', 'hc-dark'];
export const STRATEGIES = ['conventional', 'harmonised', 'separated'];

/**
 * The message states. `hue` is where convention puts the colour, `window` how far it may move and
 * still be called by the same name. Both are Emberdoor's choice (OKLCH degrees), not a standard.
 */
const HUES = {
  success: { hue: 150, window: [135, 180], chroma: 0.15 },
  warning: { hue: 78, window: [62, 98], chroma: 0.15, floor: 0.6 }, // darker than this, amber reads as brown
  error: { hue: 27, window: [12, 36], chroma: 0.19 },
  information: { hue: 250, window: [230, 268], chroma: 0.15 },
  neutral: {}, // a grey of the brand, never a hue
};
const STATES = Object.fromEntries(Object.entries(HUES).map(([name, s]) => [name, { ...s, token: STATE_TOKENS[name] }]));

// ---------- scales ----------
// A step number says how dark a colour is. The main steps keep the names design-tokens uses; a step in
// between (--brand-540) exists only when a requirement needs it.

const LADDER = [[0, 1], [50, 0.975], [100, 0.945], [200, 0.885], [300, 0.81], [400, 0.72], [500, 0.63], [600, 0.54], [700, 0.45], [800, 0.365], [900, 0.28], [950, 0.22], [1000, 0]];
const MAIN_STEPS = LADDER.map(([n]) => n);
const STEPS = Array.from({ length: 101 }, (_, i) => i * 10);

const lightnessOf = (n) => {
  const i = Math.max(1, LADDER.findIndex(([m]) => m >= n));
  const [[a, la], [b, lb]] = [LADDER[i - 1], LADDER[i]];
  return la + ((lb - la) * (n - a)) / (b - a);
};
const stepOf = (l) => STEPS.reduce((best, n) => (Math.abs(lightnessOf(n) - l) < Math.abs(lightnessOf(best) - l) ? n : best));

/** Pale and very dark colours cannot hold much chroma and look loud when they try. */
const taper = (l) => Math.min(1, ((1 - l) / 0.3) ** 0.8, (l / 0.5) ** 1.5);

function family(key, h, c) {
  const cache = new Map();
  const at = (n) => {
    if (!cache.has(n)) { const l = lightnessOf(n); cache.set(n, fromOklch({ l, c: c * taper(l), h }).hex); }
    return cache.get(n);
  };
  return { key, h, c, at, ref: (n) => `--${key}-${n}` };
}

// ---------- requirements ----------

const rgbs = new Map();
const rgbOf = (hex) => { if (!rgbs.has(hex)) rgbs.set(hex, parseCssColor(hex).rgb); return rgbs.get(hex); };
const ratio = (a, b) => contrastRatio(rgbOf(a), rgbOf(b));
const worst = (hex, against) => Math.min(...against.map((a) => ratio(hex, a)));
const meets = (hex, against, min) => worst(hex, against) >= min;

const SPECS = {
  light: { dark: false, text: 4.5, ui: 3, surfaces: { default: 0, sunken: 50, raised: 0, overlay: 0 }, ink: 900, range: [400, 740] },
  dark: { dark: true, text: 4.5, ui: 3, surfaces: { default: 960, sunken: 980, raised: 920, overlay: 900 }, ink: 100, range: [150, 600] },
  hc: { dark: false, text: 7, ui: 4.5, surfaces: { default: 0, sunken: 0, raised: 0, overlay: 0 }, ink: 1000, range: [500, 940] },
  'hc-dark': { dark: true, text: 7, ui: 4.5, surfaces: { default: 1000, sunken: 1000, raised: 1000, overlay: 1000 }, ink: 0, range: [50, 600] },
};

/** The step closest to `start` whose colour meets `min` on everything in `against`. */
function fit(fam, start, against, min) {
  const ok = STEPS.filter((n) => meets(fam.at(n), against, min));
  return ok.length ? ok.reduce((b, n) => (Math.abs(n - start) < Math.abs(b - start) ? n : b)) : null;
}

const INKS = [0, 950, 1000]; // what may be written on a solid fill: white, near-black, black
const inkFor = (neutral, fills, min) => INKS.find((n) => fills.every((f) => ratio(f, neutral.at(n)) >= min));

// ---------- message states ----------

const around = (h, [lo, hi]) => [...new Set([h, ...Array.from({ length: 7 }, (_, i) => lo + ((hi - lo) * i) / 6)])];

/** Fills a state may take in one theme: visible on every surface, and with a readable text colour. */
function candidates(fams, spec, surfaces, neutral, floor = 0) {
  const out = [];
  for (const fam of fams) {
    for (let n = spec.range[0]; n <= spec.range[1]; n += 20) {
      if (spec.ui === 3 && lightnessOf(n) < floor) continue; // high contrast on white leaves no light amber
      const hex = fam.at(n);
      if (!meets(hex, surfaces, spec.ui)) continue;
      const ink = inkFor(neutral, [hex], spec.text);
      if (ink !== undefined) out.push({ fam, n, hex, ink, seen: VISIONS.map((v) => seenLab(hex, v)) });
    }
  }
  return out;
}

const gap = (a, b) => Math.min(...a.seen.map((s, i) => labDistance(s, b.seen[i])));
const closest = (picked) => Math.min(...picked.flatMap((a, i) => picked.slice(i + 1).map((b) => gap(a, b))));

/** Moves one state at a time to the cheapest candidate, where standing too close to another is dear. */
function settle(lists, start, target, cost) {
  let picked = start;
  for (let pass = 0; pass < 12; pass += 1) {
    const before = picked;
    for (let i = 0; i < lists.length; i += 1) {
      const others = picked.filter((_, j) => j !== i);
      const price = (c) => cost(c, i) + others.reduce((s, o) => s + 1e4 * Math.max(0, target - gap(c, o)) ** 2, 0);
      const best = lists[i].reduce((b, c) => { const p = price(c); return p < b.p ? { c, p } : b; }, { c: picked[i], p: price(picked[i]) }).c;
      picked = picked.map((c, j) => (j === i ? best : c));
    }
    if (picked.every((c, i) => c === before[i])) break;
  }
  return picked;
}

function chooseSolids(lists, spec, widest, wanted) {
  const home = spec.dark ? 400 : 600;
  const cost = (c, i) => Math.abs(c.n - home) / 1000 + Math.abs(c.fam.h - (wanted[i] ?? c.fam.h)) / 100;
  // The search only ever goes to a better neighbour, so it starts from several places.
  const [pale, deep] = spec.range;
  const starts = [() => home, () => pale, () => deep, (i) => (i % 2 ? pale : deep), (i) => (i % 2 ? deep : pale)]
    .map((from) => lists.map((l, i) => l.reduce((b, c) => (Math.abs(c.n - from(i)) < Math.abs(b.n - from(i)) ? c : b))));
  const reach = (target) => starts.map((s) => settle(lists, s, target, cost)).reduce((b, p) => (closest(p) > closest(b) ? p : b));
  let best = reach(DEFAULT_SEPARATION + 0.005);
  if (!widest) return closest(best) >= DEFAULT_SEPARATION ? best : reach(DEFAULT_SEPARATION + 0.001);
  for (let target = DEFAULT_SEPARATION + 0.01; target < 0.3; target += 0.01) {
    const next = reach(target);
    if (closest(next) > closest(best)) best = next;
  }
  return best;
}

// ---------- one theme ----------

/** Turns `hex` into the brand roles of a theme, or finds the nearest step of the brand scale that can be. */
function action(ctx) {
  const { seed, brand, neutral, spec, surfaces } = ctx;
  const seedStep = stepOf(toOklch(seed).l);
  const near = STEPS.map((n) => ({ ref: brand.ref(n), hex: brand.at(n), n })).sort((a, b) => separation(a.hex, seed) - separation(b.hex, seed));
  for (const base of [{ ref: '--brand-seed', hex: seed, n: seedStep }, ...near]) {
    if (!meets(base.hex, surfaces, spec.ui)) continue;
    for (const size of [60, 30]) {
      for (const dir of spec.dark ? [-1, 1] : [1, -1]) {
        const steps = [base.n + dir * size, base.n + dir * 2 * size];
        if (steps.some((n) => n < 0 || n > 1000)) continue;
        const fills = [base.hex, ...steps.map(brand.at)];
        const ink = inkFor(neutral, fills, spec.text);
        if (ink === undefined || !fills.every((f) => meets(f, surfaces, spec.ui))) continue;
        if (separation(fills[0], fills[1]) < 0.02 || separation(fills[1], fills[2]) < 0.02) continue;
        return { base, hover: steps[0], active: steps[1], ink };
      }
    }
  }
  throw new Error('no step of the brand scale can be an action colour'); // unreachable: black and white always pass one theme
}

/** The seed itself when it meets the requirement, else the nearest step of its scale that does. */
function nearestToSeed({ seed, brand }, against, min) {
  if (meets(seed, against, min)) return { ref: '--brand-seed', hex: seed };
  return STEPS.map((n) => ({ ref: brand.ref(n), hex: brand.at(n) }))
    .filter((c) => meets(c.hex, against, min))
    .reduce((b, c) => (separation(c.hex, seed) < separation(b.hex, seed) ? c : b));
}

function buildTheme(ctx) {
  const { spec, theme, brand, neutral, solids, adaptations, seed } = ctx;
  const t = {};
  const use = (name, fam, n) => { t[name] = fam.ref(n); ctx.used.set(fam.ref(n), fam.at(n)); };
  const moved = (role, from, measured, needed, to, against) => adaptations.push({ theme, role, seed: from, ratio: measured, needed, against, used: to, distance: separation(from, to) });
  const { surfaces } = ctx;
  const pale = spec.dark ? 880 : 70;

  for (const [k, n] of Object.entries(spec.surfaces)) use(`--color-surface-${k}`, neutral, n);
  use('--color-text-default', neutral, spec.ink);
  use('--color-text-muted', neutral, fit(neutral, spec.dark ? 300 : 680, surfaces, spec.text));
  use('--color-text-subtle', neutral, fit(neutral, 500, surfaces, spec.text));
  use('--color-text-disabled', neutral, spec.dark ? 600 : 400);
  use('--color-border-subtle', neutral, spec.dark ? 800 : 200);
  use('--color-border-default', neutral, spec.dark ? 700 : 300);
  use('--color-border-strong', neutral, fit(neutral, 500, surfaces, spec.ui));
  use('--color-action-disabled', neutral, spec.dark ? 850 : 100);

  const a = action(ctx);
  t['--color-action-primary'] = a.base.ref;
  t['--color-surface-accent'] = a.base.ref;
  ctx.used.set(a.base.ref, a.base.hex);
  use('--color-action-primary-hover', brand, a.hover);
  use('--color-action-primary-active', brand, a.active);
  use('--color-text-on-accent', neutral, a.ink);
  if (a.base.hex !== seed) {
    const onPage = worst(seed, surfaces);
    if (onPage < spec.ui) moved('--color-action-primary', seed, onPage, spec.ui, a.base.hex, 'the surfaces');
    else moved('--color-action-primary', seed, Math.max(...INKS.map((n) => ratio(seed, neutral.at(n)))), spec.text, a.base.hex, 'its own text, with hover and active');
  }
  for (const [role, min] of [['--color-text-link', spec.text], ['--color-focus-ring', spec.ui]]) {
    const c = nearestToSeed(ctx, surfaces, min);
    t[role] = c.ref;
    ctx.used.set(c.ref, c.hex);
    if (c.hex !== seed) moved(role, seed, worst(seed, surfaces), min, c.hex, 'the surfaces');
  }
  use('--color-surface-selected', brand, pale);
  use('--color-border-selected', brand, fit(brand, 500, [...surfaces, brand.at(pale)], spec.ui));

  Object.entries(STATES).forEach(([name, s], i) => {
    const { fam, n, hex, ink } = solids[i];
    if (n === 'given') { t[`--color-surface-${s.token}`] = `--${s.token}-given`; } else use(`--color-surface-${s.token}`, fam, n);
    const asked = ctx.given[name];
    if (asked && hex !== asked) moved(`--color-surface-${s.token}`, asked, worst(asked, surfaces), spec.ui, hex, 'the surfaces');
    use(`--color-text-on-${s.token}`, neutral, ink);
    use(`--color-surface-${s.token}-subtle`, fam, pale);
    const ground = [...surfaces, fam.at(pale)];
    use(`--color-text-${s.token}`, fam, fit(fam, spec.dark ? 300 : 700, ground, spec.text));
    use(`--color-border-${s.token}`, fam, fit(fam, 500, ground, spec.ui));
  });
  return t;
}

// ---------- the palette ----------

const turn = (from, to) => ((to - from + 540) % 360) - 180;
const within = (v, [lo, hi]) => Math.min(hi, Math.max(lo, v));

/** Hue and chroma each state aims for under a strategy. */
function aims(strategy, seed) {
  return Object.fromEntries(Object.entries(STATES).filter(([, s]) => s.hue !== undefined).map(([name, s]) => {
    if (strategy !== 'harmonised' || seed.c < 0.02) return [name, { h: s.hue, c: s.chroma }];
    const pull = within(turn(s.hue, seed.h) * 0.35, [-12, 12]);
    return [name, { h: within(s.hue + pull, s.window), c: within((s.chroma + seed.c) / 2, [0.12, 0.2]) }];
  }));
}

/**
 * @param {{seed: string, strategy: string, given?: Record<string,string>, themes?: string[]}} options
 *   seed and given colours as '#rrggbb'
 */
export function buildPalette({ seed, strategy, given = {}, themes = THEMES }) {
  const lch = toOklch(seed);
  const brand = family('brand', lch.h, lch.c);
  const neutral = family('neutral', lch.h, Math.min(0.012, lch.c));
  const used = new Map([['--brand-seed', seed]]);
  for (const n of MAIN_STEPS) for (const f of [neutral, brand]) used.set(f.ref(n), f.at(n));
  const aim = aims(strategy, lch);
  const adaptations = [];
  const places = new Map(themes.map((theme) => [theme, { spec: SPECS[theme], surfaces: [...new Set(Object.values(SPECS[theme].surfaces).map(neutral.at))] }]));

  const wanted = Object.keys(STATES).map((name) => aim[name]?.h);
  const solidsFor = (theme, widest, fixed) => {
    const { spec, surfaces } = places.get(theme);
    const lists = Object.entries(STATES).map(([name, s], i) => {
      if (given[name]) return givenCandidates(s, given[name], spec, surfaces, neutral, used);
      if (s.hue === undefined) return candidates([neutral], spec, surfaces, neutral);
      const hues = fixed ? [fixed[i]] : around(aim[name].h, s.window);
      return candidates(hues.map((h) => family(s.token, h, aim[name].c)), spec, surfaces, neutral, s.floor);
    });
    return chooseSolids(lists, spec, widest, wanted);
  };
  const solids = strategy === 'separated' ? widestHues(themes, solidsFor) : nearestHues(themes, solidsFor, wanted);
  const out = Object.fromEntries(themes.map((theme) => [theme,
    buildTheme({ ...places.get(theme), theme, seed, brand, neutral, solids: solids.get(theme), given, adaptations, used })]));
  const palette = { seed, strategy, given, primitives: sortPrimitives(used), themes: out, adaptations };
  return { ...palette, summary: summarise(palette) };
}

// A state keeps one hue in every theme, so the hues have to suit the theme with the least room, which is
// usually high contrast on white.

/** Hues that give the widest distance: each theme proposes a set, and the best set for all is kept. */
function widestHues(themes, solidsFor) {
  let best = null;
  for (const lead of themes) {
    const hues = solidsFor(lead, true).map((c) => c.fam.h);
    const solids = new Map(themes.map((t) => [t, solidsFor(t, true, hues)]));
    const gaps = [...solids.values()].map(closest);
    const score = [Math.min(...gaps), gaps[0]]; // the weakest theme first, then the first theme
    if (!best || score[0] > best.score[0] + 0.005 || (score[0] > best.score[0] - 0.005 && score[1] > best.score[1])) best = { solids, score };
  }
  return best.solids;
}

/** The hues wanted, or else the smallest change of one or two of them that keeps the states apart. */
function nearestHues(themes, solidsFor, wanted) {
  const options = Object.values(STATES).map((s, i) => (s.hue === undefined ? [wanted[i]] : around(wanted[i], s.window)));
  const single = options.flatMap((hs, i) => hs.filter((h) => h !== wanted[i]).map((h) => wanted.map((w, j) => (j === i ? h : w))));
  const double = single.flatMap((set, k) => single.slice(k + 1).map((other) => wanted.map((w, j) => (set[j] !== w ? set[j] : other[j]))));
  const change = (set) => set.reduce((sum, h, i) => sum + (h === undefined ? 0 : Math.abs(h - wanted[i])), 0);
  let best = null;
  for (const hues of [wanted, ...[...single, ...double].sort((a, b) => change(a) - change(b))]) {
    const solids = new Map();
    let score = Infinity;
    for (const t of [...themes].reverse()) { // the tightest themes are last in the list: ask them first
      solids.set(t, solidsFor(t, false, hues));
      score = Math.min(score, closest(solids.get(t)));
      if (score < DEFAULT_SEPARATION && best) break;
    }
    if (!best || (solids.size === themes.length && score > best.score)) best = { solids, score };
    if (score >= DEFAULT_SEPARATION) break;
  }
  return best.solids;
}

/** A state colour a person gave: itself when it can be the fill, else the nearest step that can. */
function givenCandidates(state, hex, spec, surfaces, neutral, used) {
  const lch = toOklch(hex);
  const fam = family(state.token, lch.h, lch.c);
  used.set(`--${state.token}-given`, hex);
  const ink = inkFor(neutral, [hex], spec.text);
  if (meets(hex, surfaces, spec.ui) && ink !== undefined) return [{ fam, n: 'given', hex, ink, seen: VISIONS.map((v) => seenLab(hex, v)) }];
  const all = candidates([fam], { ...spec, range: [0, 1000] }, surfaces, neutral);
  return [all.reduce((b, c) => (separation(c.hex, hex) < separation(b.hex, hex) ? c : b))];
}

const FAMILY_ORDER = ['brand', 'neutral', ...Object.values(STATES).map((s) => s.token)];
function sortPrimitives(used) {
  const key = (name) => { const [, fam, step] = /^--([a-z]+)-(\w+)$/.exec(name); return [FAMILY_ORDER.indexOf(fam), step === 'seed' || step === 'given' ? -1 : Number(step)]; };
  return Object.fromEntries([...used].sort(([a], [b]) => { const [x, y] = [key(a), key(b)]; return x[0] - y[0] || x[1] - y[1]; }));
}

/** The numbers a person needs to compare options. */
function summarise(palette) {
  const report = checkPalette(tokenMaps(palette), toManifest(palette));
  const apart = report.separation.reduce((m, r) => (r.distance < m.distance ? r : m));
  const tight = report.contrast.reduce((m, r) => (r.ratio / r.min < m.ratio / m.min ? r : m));
  const [first] = Object.keys(palette.themes);
  const solid = (name) => palette.primitives[palette.themes[first][name]];
  const brandLike = Object.entries(STATES).filter(([, s]) => s.hue !== undefined)
    .map(([name, s]) => ({ name, distance: separation(solid('--color-action-primary'), solid(`--color-surface-${s.token}`)) }))
    .filter((x) => x.distance < DEFAULT_SEPARATION);
  const byTheme = Object.fromEntries(Object.keys(palette.themes).map((t) => [t, Math.min(...report.separation.filter((r) => r.theme === t).map((r) => r.distance))]));
  return { code: report.code, separation: apart, byTheme, contrast: tight, brandLike };
}
