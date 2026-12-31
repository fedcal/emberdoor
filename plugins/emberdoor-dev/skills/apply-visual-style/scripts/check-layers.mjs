#!/usr/bin/env node
// Emberdoor: checks surfaces that lie on each other, for the recipes "layered elevation" and "dark first".
// Apache-2.0. Node >= 22, standard library only. No install, no network.
//
// Usage:
//   node check-layers.mjs <styles.css ...> [--levels '--color-surface-default,--color-surface-raised,--color-surface-overlay']
//        [--text --color-text-default] [--dark-first]
//
// Levels go from the page up. In every theme the text must read on each level; in a dark theme each level must be
// lighter than the one below. A rule with a shadow must take it from a token and have a border, since forced colours
// removes shadows. What moves must stop for a person who asked for less motion.
//
// Exit codes: 0 clean, 1 findings, 2 nothing found wrong but something could not be measured.

import process from 'node:process';
import { readDeclarations, readThemes, resolve, parseCssColor, luminance, measurePair, showRatio, isMain } from '../../design-tokens/scripts/check-token-contrast.mjs';
import { motionFindings } from './motion.mjs';

const LEVELS = '--color-surface-default,--color-surface-raised,--color-surface-overlay';
const NEEDED = 4.5;

const colourOf = (tokens, name) => { const r = resolve(tokens, name); const c = r.error ? null : parseCssColor(r.value); return c && c.alpha === 1 && !c.outOfGamut ? c.rgb : null; };
const isDark = (tokens, { levels, text }) => { const [s, t] = [colourOf(tokens, levels[0]), colourOf(tokens, text)]; return s && t ? luminance(s) < luminance(t) : null; };

/** Text on every level, and levels that get lighter where the theme is dark. */
function themeFindings(theme, tokens, opts) {
  const r = { findings: [], unmeasured: [], passed: [] };
  for (const level of opts.levels) {
    const m = measurePair(tokens, { foreground: opts.text, background: level });
    if (m.error) r.unmeasured.push(`[${theme}] ${opts.text} on ${level}: ${m.error}`);
    else (m.ratio >= NEEDED ? r.passed : r.findings).push(`[${theme}] ${opts.text} on ${level}: ${showRatio(m.ratio)}:1, needs ${NEEDED}:1 [WCAG 2.2 SC 1.4.3]`);
  }
  if (!isDark(tokens, opts)) return r;
  for (const [i, level] of opts.levels.slice(1).entries()) {
    const [below, above] = [colourOf(tokens, opts.levels[i]), colourOf(tokens, level)];
    if (below && above && luminance(above) <= luminance(below)) r.findings.push(`[${theme}] ${level} is not lighter than ${opts.levels[i]}: on a dark page a shadow hardly shows, so the surface itself has to say that it is higher`);
  }
  return r;
}

const FOCUS = /:focus/;
const isShadow = (d) => d.name === 'box-shadow' && !/^(none|unset|initial|inherit)$/.test(d.value.trim()) && !FOCUS.test(d.selector);
const hasBorder = (d) => /^border(-(width|style|block|inline|top|bottom))?$/.test(d.name) && !/^(0|none)\b/.test(d.value.trim());
const baseOf = (selector) => selector.replace(/:{1,2}[\w-]+(\([^)]*\))?/g, '');

function shadowFindings(all) {
  const shadows = all.filter(isShadow);
  const literal = shadows.filter((d) => !/^var\([^()]*\)$/.test(d.value.trim())).map((d) => `${d.selector}: the shadow \`${d.value}\` is written in place: use an elevation token, so that the same height looks the same everywhere`);
  const bare = [...new Set(shadows.map((d) => d.selector))]
    .filter((s) => !all.some((d) => hasBorder(d) && [s, baseOf(s)].includes(d.selector)))
    .map((s) => `${s}: a shadow and no border: forced colours removes the shadow, so the edge disappears (a transparent border is enough)`);
  return [...literal, ...bare];
}

/** The dark colours are the base, the light ones are a complete theme, and the browser is told of both. */
function darkFirstFindings(all, { themes, own }, opts) {
  const out = [];
  if (isDark(themes.get('default'), opts) === false) out.push('the colours with no condition are the light ones: in a dark-first product they are the dark ones, so that a page with no setting is dark');
  const light = [...themes].filter(([name, tokens]) => name !== 'default' && isDark(tokens, opts) === false).map(([name]) => name);
  if (!light.length) out.push('there is no light theme: a person in sunlight, or one who reads dark pages badly, has no other choice');
  for (const name of light) for (const token of [...opts.levels, opts.text]) if (!own.get(name).has(token)) out.push(`[${name}] ${token} is not set, so the light theme keeps the dark value`);
  const schemes = all.filter((d) => d.name === 'color-scheme');
  for (const word of ['dark', 'light']) if (!schemes.some((d) => new RegExp(`\\b${word}\\b`).test(d.value))) out.push(`no \`color-scheme: ${word}\`: the browser draws its own scroll bars and form fields for the other theme`);
  return out;
}

export function check(files, opts) {
  const all = readDeclarations(files);
  const read = readThemes(files);
  const parts = [...read.themes].filter(([name]) => !/prefers-reduced-motion|@container|@supports/.test(name)).map(([theme, tokens]) => themeFindings(theme, tokens, opts));
  const moving = all.filter((d) => !d.selector.startsWith(':root'));
  return {
    findings: [...parts.flatMap((p) => p.findings), ...shadowFindings(all), ...motionFindings(moving, all), ...(opts.darkFirst ? darkFirstFindings(all, read, opts) : [])],
    unmeasured: parts.flatMap((p) => p.unmeasured),
    passed: parts.flatMap((p) => p.passed),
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
  if (!o.files.length) throw new Error('usage: check-layers.mjs <styles.css ...> [--levels a,b,c] [--text name] [--dark-first]');
  const levels = o.levels.split(',').map((s) => s.trim()).filter(Boolean);
  if (levels.length < 2) throw new Error('--levels needs at least two tokens, from the page up');
  return { ...o, levels };
}

export function main(args) {
  try {
    const opts = parseArgs(args);
    const r = check(opts.files, opts);
    r.findings.forEach((f) => console.error(`FAIL  ${f}`));
    r.unmeasured.forEach((u) => console.error(`NOT MEASURED  ${u}`));
    r.passed.forEach((p) => console.log(`pass  ${p}`));
    return r.findings.length ? 1 : r.unmeasured.length || !r.passed.length ? 2 : 0;
  } catch (e) {
    console.error(`could not measure: ${e.message}`);
    return 2;
  }
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv.slice(2));
