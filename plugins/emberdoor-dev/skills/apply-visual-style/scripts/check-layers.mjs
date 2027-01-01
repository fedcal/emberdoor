#!/usr/bin/env node
// Emberdoor: checks surfaces that lie on each other, for the recipes "layered elevation" and "dark first".
// Apache-2.0. Node >= 22, standard library only. No install, no network.
//
// Usage:
//   node check-layers.mjs <styles.css ...> [--levels '--color-surface-default,--color-surface-raised,--color-surface-overlay']
//        [--text --color-text-default,--color-text-muted] [--dark-first]
//
// Levels go from the page up. In every theme each --text token must read on each level, and so must the text of each rule
// on the surface of that rule, also under each @media. The edge of a control needs 3:1 on every level, unless its fill has it. In a dark theme
// each level must be lighter than the one below. At most three heights cast a shadow: Emberdoor's own limit. A rule with a shadow must take it from a token and have a border, since forced colours
// removes shadows. What moves must stop for a person who asked for less motion.
//
// Exit codes: 0 clean, 1 findings, 2 nothing found wrong but something could not be measured.

import process from 'node:process';
import { readDeclarations, readThemes, resolve, parseCssColor, luminance, contrastRatio, measurePair, showRatio, isMain } from '../../design-tokens/scripts/check-token-contrast.mjs';
import { colourIn, isInside } from './check-glass.mjs';
import { motionFindings } from './motion.mjs';
import { flat } from '../../../lib/printable.mjs';

const LEVELS = '--color-surface-default,--color-surface-raised,--color-surface-overlay';
const NEEDED = 4.5;
const EDGE = 3;
const HEIGHTS = 3;

const colourOf = (tokens, name) => { const r = resolve(tokens, name); const c = r.error ? null : parseCssColor(r.value); return c && c.alpha === 1 && !c.outOfGamut ? c.rgb : null; };
const isDark = (tokens, { levels, text: [text] }) => { const [s, t] = [colourOf(tokens, levels[0]), colourOf(tokens, text)]; return s && t ? luminance(s) < luminance(t) : null; };

/** Text on every level, and levels that get lighter where the theme is dark. */
function themeFindings(theme, tokens, opts) {
  const r = { findings: [], unmeasured: [], passed: [] };
  for (const text of opts.text) for (const level of opts.levels) {
    const m = measurePair(tokens, { foreground: text, background: level });
    if (m.error) r.unmeasured.push(`[${theme}] ${text} on ${level}: ${m.error}`);
    else (m.ratio >= NEEDED ? r.passed : r.findings).push(`[${theme}] ${text} on ${level}: ${showRatio(m.ratio)}:1, needs ${NEEDED}:1 [WCAG 2.2 SC 1.4.3]`);
  }
  if (!isDark(tokens, opts)) return r;
  for (const [i, level] of opts.levels.slice(1).entries()) {
    const [below, above] = [colourOf(tokens, opts.levels[i]), colourOf(tokens, level)];
    if (below && above && luminance(above) <= luminance(below)) r.findings.push(`[${theme}] ${level} is not lighter than ${opts.levels[i]}: on a dark page a shadow hardly shows, so the surface itself has to say that it is higher`);
  }
  return r;
}

const FOCUS = /:focus/;
const FILL = /^background(-color)?$/;
const NOTHING = /^(none|transparent|inherit|initial|unset|currentcolor)$/i;
const CONTROL = /(^|[\s>+~,])(button|input|select|textarea)(?![\w-])[^\s>+~]*$|\.(btn|button|input|field|control|select)(?![\w])[\w-]*[^\s>+~]*$|\[role=["']?(button|checkbox|switch|textbox|combobox)/i;
const parts = (value) => value.match(/[\w-]+\((?:[^()]|\([^()]*\))*\)|\S+/g) ?? [];
const underMedia = (d) => d.conditions.filter((c) => !c.startsWith('@supports')).join(' ');
const ownRule = (d) => !d.selector.startsWith(':root') && !d.name.startsWith('--');

/** What each rule paints: its text on its own surface, or on that of the rule around it, and the edge of each control. */
function ruleFindings(theme, tokens, all, opts, media = '') {
  const r = { findings: [], unmeasured: [], passed: [] };
  // Under a condition the rules with no condition hold too, and only what the condition changes is measured again.
  const rules = all.filter((d) => ownRule(d) && ['', media].includes(underMedia(d)));
  const changed = new Set(rules.filter((d) => underMedia(d) === media).map((d) => d.selector));
  const isAsked = (selector) => !media || [...changed].some((c) => c === selector || isInside(selector, c) || baseOf(selector) === c);
  for (const d of rules) if (d.name === 'opacity' && changed.has(d.selector) && Number(d.value) > 0 && Number(d.value) < 1 && !/:disabled|\[disabled/.test(d.selector)) r.unmeasured.push(`[${theme}] ${d.selector}: opacity ${d.value} changes the contrast of all that is in it: write the colours as they are seen`);
  const last = (selector, test) => rules.filter((d) => d.selector === selector && test(d)).at(-1)?.value.trim();
  const fills = [...new Set(rules.filter((d) => FILL.test(d.name) && !NOTHING.test(d.value.trim())).map((d) => d.selector))];
  const surfaceOf = (selector) => [selector, baseOf(selector), ...fills.filter((f) => isInside(selector, f)).toSorted((a, b) => b.length - a.length)].find((s) => fills.includes(s));
  const known = new Set(opts.text.map((t) => `var(${t})`));
  for (const selector of new Set(rules.filter((d) => d.name === 'color' && !NOTHING.test(d.value.trim())).map((d) => d.selector))) {
    if (!isAsked(selector) || /:disabled|\[disabled/.test(selector)) continue;
    const value = last(selector, (d) => d.name === 'color');
    const on = surfaceOf(selector);
    if (!on && known.has(value)) continue; // it was measured on every level
    const fill = on && last(on, (d) => FILL.test(d.name));
    const [text, ground] = [colourIn(tokens, value), fill ? colourIn(tokens, fill) : null];
    if (!ground || ground.alpha < 1 || !text || text.alpha < 1) { r.unmeasured.push(`[${theme}] ${selector}: ${!on ? `the text is ${value} and the rule has no surface: give the token to --text, so that it is measured on every level` : `cannot read ${!ground || ground.alpha < 1 ? `an opaque surface (${fill})` : `an opaque text colour (${value})`}`}`); continue; }
    const ratio = contrastRatio(text.rgb, ground.rgb);
    (ratio >= NEEDED ? r.passed : r.findings).push(`[${theme}] ${selector}: ${showRatio(ratio)}:1, needs ${NEEDED}:1 [WCAG 2.2 SC 1.4.3]`);
  }
  for (const selector of new Set(rules.filter((d) => (/^border(-color)?$/.test(d.name) || FILL.test(d.name)) && CONTROL.test(baseOf(d.selector))).map((d) => d.selector))) {
    if (!isAsked(selector) || /:disabled|\[disabled/.test(selector) || FOCUS.test(selector)) continue;
    const border = last(selector, (d) => /^border(-color)?$/.test(d.name));
    const read = [border && parts(border).map((p) => colourIn(tokens, p)).find(Boolean), colourIn(tokens, last(selector, (d) => FILL.test(d.name)))].filter((c) => c && c.alpha === 1);
    if (!read.length) { r.unmeasured.push(`[${theme}] ${selector}: cannot read the edge or the fill of this control`); continue; }
    for (const level of opts.levels) {
      const ground = colourOf(tokens, level);
      if (!ground) continue; // named already with the text
      const best = Math.max(...read.map((c) => contrastRatio(c.rgb, ground)));
      (best >= EDGE ? r.passed : r.findings).push(`[${theme}] ${selector}: the edge is seen on ${level} at: ${showRatio(best)}:1, needs ${EDGE}:1 [WCAG 2.2 SC 1.4.11]`);
    }
  }
  return r;
}

const isShadow = (d) => d.name === 'box-shadow' && !/^(none|unset|initial|inherit)$/.test(d.value.trim()) && !FOCUS.test(d.selector);
const hasBorder = (d) => /^border(-(width|style|block|inline|top|bottom))?$/.test(d.name) && !/^(0|none)\b/.test(d.value.trim());
const baseOf = (selector) => selector.replace(/:{1,2}[\w-]+(\([^)]*\))?/g, '');

function shadowFindings(all) {
  const shadows = all.filter(isShadow);
  const literal = shadows.filter((d) => !/^var\([^()]*\)(\s*,\s*var\([^()]*\))*$/.test(d.value.trim())).map((d) => `${d.selector}: the shadow \`${d.value}\` is written in place: use an elevation token, so that the same height looks the same everywhere`);
  const bare = [...new Set(shadows.map((d) => d.selector))]
    .filter((s) => !all.some((d) => hasBorder(d) && [s, baseOf(s)].includes(d.selector)))
    .map((s) => `${s}: a shadow and no border: forced colours removes the shadow, so the edge disappears (a transparent border is enough)`);
  const heights = new Set(shadows.map((d) => d.value.trim()));
  const many = heights.size > HEIGHTS ? [`${heights.size} heights cast a shadow: people do not count shadows, and Emberdoor's own limit is ${HEIGHTS}`] : [];
  return [...literal, ...bare, ...many];
}

/** The dark colours are the base, the light ones are a complete theme, and the browser is told of both. */
function darkFirstFindings(all, { themes, own }, opts) {
  const out = [];
  if (isDark(themes.get('default'), opts) === false) out.push('the colours with no condition are the light ones: in a dark-first product they are the dark ones, so that a page with no setting is dark');
  const light = [...themes].filter(([name, tokens]) => name !== 'default' && isDark(tokens, opts) === false).map(([name]) => name);
  if (!light.length) out.push('there is no light theme: a person in sunlight, or one who reads dark pages badly, has no other choice');
  for (const name of light) for (const token of [...opts.levels, ...opts.text]) if (!own.get(name).has(token)) out.push(`[${name}] ${token} is not set, so the light theme keeps the dark value`);
  const schemes = all.filter((d) => d.name === 'color-scheme');
  for (const word of ['dark', 'light']) if (!schemes.some((d) => new RegExp(`\\b${word}\\b`).test(d.value))) out.push(`no \`color-scheme: ${word}\`: the browser draws its own scroll bars and form fields for the other theme`);
  return out;
}

/** Conditions that change what a person sees and still show the colours of the page. System colours and paper are not measured. */
const MEDIA = /^(?!.*(forced-colors: active|\bprint\b)).+/;
/** The rules under each condition, with the tokens that hold there: those of the theme with the same condition, or each theme for a width. */
function underConditions(all, themes, opts) {
  const conditions = [...new Set(all.filter((d) => ownRule(d) && /^(color|opacity|background(-color)?|border(-color)?)$/.test(d.name)).map(underMedia))].filter((c) => c && MEDIA.test(c));
  return conditions.flatMap((media) => {
    const exact = [...themes].filter(([name]) => name === media);
    const fits = exact.length ? exact : [...themes].filter(([name]) => !name.includes('@') && (!/prefers-color-scheme/.test(media) || name === 'default'));
    return fits.map(([name, tokens]) => ruleFindings(name === media ? name : `${name}, ${media}`, tokens, all, opts, media));
  });
}

export function check(files, opts) {
  const all = readDeclarations(files);
  const read = readThemes(files);
  const measured = [...read.themes].filter(([name]) => !/prefers-reduced-motion|@container|@supports/.test(name)).flatMap(([theme, tokens]) => [themeFindings(theme, tokens, opts), ruleFindings(theme, tokens, all, opts)]).concat(underConditions(all, read.themes, opts));
  const moving = all.filter((d) => !d.selector.startsWith(':root'));
  return {
    findings: [...measured.flatMap((p) => p.findings), ...shadowFindings(all), ...motionFindings(moving, all), ...(opts.darkFirst ? darkFirstFindings(all, read, opts) : [])],
    unmeasured: measured.flatMap((p) => p.unmeasured),
    passed: measured.flatMap((p) => p.passed),
  };
}

function parseArgs(args) {
  const o = { files: [], levels: LEVELS, text: '--color-text-default', darkFirst: false };
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--dark-first') { o.darkFirst = true; continue; }
    if (['--levels', '--text'].includes(args[i])) {
      if (args[i + 1] === undefined) throw new Error(`${args[i]} needs a value`);
      o[args[i].slice(2)] = args[i += 1];
    } else if (args[i].startsWith('--')) throw new Error(`unknown option ${args[i]}`);
    else o.files.push(args[i]);
  }
  if (!o.files.length) throw new Error('usage: check-layers.mjs <styles.css ...> [--levels a,b,c] [--text a,b] [--dark-first]');
  const levels = o.levels.split(',').map((s) => s.trim()).filter(Boolean);
  if (levels.length < 2) throw new Error('--levels needs at least two tokens, from the page up');
  const text = o.text.split(',').map((x) => x.trim()).filter(Boolean);
  if (!text.length) throw new Error('--text needs a token');
  return { ...o, levels, text };
}

export function main(args) {
  try {
    const opts = parseArgs(args);
    const r = check(opts.files, opts);
    r.findings.forEach((f) => console.error(flat(`FAIL  ${f}`)));
    r.unmeasured.forEach((u) => console.error(flat(`NOT MEASURED  ${u}`)));
    r.passed.forEach((p) => console.log(flat(`pass  ${p}`)));
    return r.findings.length ? 1 : r.unmeasured.length || !r.passed.length ? 2 : 0;
  } catch (e) {
    console.error(flat(`could not measure: ${e.message}`));
    return 2;
  }
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv.slice(2));
