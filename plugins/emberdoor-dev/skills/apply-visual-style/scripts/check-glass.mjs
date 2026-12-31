#!/usr/bin/env node
// Emberdoor: checks translucent "glass" surfaces.
// Apache-2.0. Node >= 22, standard library only. No install, no network.
//
// Usage:
//   node check-glass.mjs --tint 'rgb(255 255 255 / .7)' --text '#111' [--over '#000,#fff'] [--min 4.5]
//   node check-glass.mjs <styles.css> [more.css ...] [--over ...] [--min ...]
//
// --min may be raised freely. Below 4.5 it needs --lowered-by 'person, YYYY-MM-DD, reason', and every run
// prints that decision. Text coloured by a rule inside the glass (`.glass p { color: ... }`) is measured too.
//
// The first form measures one tint. The second finds every rule with backdrop-filter and checks the
// tint in every theme and the rules that let a person have less of it.
//
// The text is measured over the darkest and the lightest background the surface may meet. Blur is not
// used in the sum: it evens a background out and promises nothing about its lightness.
//
// Exit codes: 0 clean, 1 findings, 2 nothing found wrong but something could not be measured.

import process from 'node:process';
import { visibleLine } from '../../../lib/printable.mjs';
import {
  readDeclarations, readThemes, resolve, parseCssColor, luminance, contrastRatio, composite, showRatio, isMain, readLowering, describeLowering,
} from '../../design-tokens/scripts/check-token-contrast.mjs';
import { motionFindings } from './motion.mjs';

const DEFAULT_OVER = ['#000000', '#ffffff'];

/** Lowest ratio the text can have on the tint, whatever lies between the darkest and lightest background. */
export function worstRatio(tint, alpha, text, over) {
  const grounds = over.map((o) => composite(tint, alpha, o));
  const light = grounds.map(luminance);
  const t = luminance(text);
  if (t >= Math.min(...light) && t <= Math.max(...light)) return 1; // some background in between gives the text its own colour
  return Math.min(...grounds.map((g) => contrastRatio(text, g)));
}

/** Smallest opacity, in hundredths, at which the text passes; null when none does. */
export function smallestOpacity(tint, text, over, min) {
  for (let a = 0; a <= 100; a += 1) if (worstRatio(tint, a / 100, text, over) >= min) return a / 100;
  return null;
}

function measure(tint, text, { over, min }) {
  const ratio = worstRatio(tint.rgb, tint.alpha, text.rgb, over);
  if (ratio >= min) return { ok: true, text: `${showRatio(ratio)}:1 at worst, needs ${min}:1` };
  const enough = smallestOpacity(tint.rgb, text.rgb, over, min);
  return { ok: false, text: `${showRatio(ratio)}:1 at worst, needs ${min}:1 [WCAG 2.2 SC 1.4.3]; ${enough === null ? 'no opacity of this tint passes: change the tint or the text' : `smallest opacity that passes: ${enough.toFixed(2)}`}` };
}

// ---------- stylesheets ----------

const BLUR = /^(-webkit-)?backdrop-filter$/;
const isOn = (d) => BLUR.test(d.name) && d.value.trim() !== 'none';
const inMedia = (d, query) => d.conditions.some((c) => c.includes(query));

/** What the rules of one glass selector lack. */
function missingRules(rules) {
  const found = [];
  const blur = rules.filter(isOn);
  if (blur.some((d) => !d.conditions.some((c) => c.startsWith('@supports') && c.includes('backdrop-filter')))) {
    found.push('the blur is not inside @supports (backdrop-filter: ...): put an opaque background first and add the glass there');
  }
  const less = rules.filter((d) => inMedia(d, 'prefers-reduced-transparency'));
  if (!less.some((d) => BLUR.test(d.name) && !isOn(d)) || !less.some((d) => /^background(-color)?$/.test(d.name))) {
    found.push('no @media (prefers-reduced-transparency: reduce) rule sets an opaque background and backdrop-filter: none');
  }
  if (!rules.some((d) => /^border(-(width|style|color|block|inline))?$/.test(d.name) && !/^(0|none)\b/.test(d.value))) {
    found.push('no border: forced colours removes shadows and background images, so the edge disappears');
  }
  return found;
}

const last = (rules, test) => rules.filter(test).at(-1)?.value;

/** The colour of a value in a theme, or null when this script cannot read it. */
export function colourIn(tokens, value) {
  if (!value) return null;
  const r = resolve(new Map([...tokens, ['(value)', value]]), '(value)');
  const c = r.error ? null : parseCssColor(r.value);
  return c && !c.outOfGamut ? c : null;
}

/** True when `inner` selects something inside what `outer` selects: `.glass p`, `.glass > .title`. */
export const isInside = (inner, outer) => inner.split(',').some((part) => part.trim().startsWith(`${outer} `) || part.trim().startsWith(`${outer}>`));

function checkFiles(files, limits) {
  const findings = [];
  const unmeasured = [];
  const passed = [];
  const all = readDeclarations(files);
  const { themes } = readThemes(files);
  const selectors = [...new Set(all.filter(isOn).map((d) => d.selector))];
  if (selectors.length === 0) unmeasured.push('no rule uses backdrop-filter in these files');
  for (const selector of selectors) {
    const rules = all.filter((d) => d.selector === selector);
    findings.push(...missingRules(rules).map((m) => `${selector}: ${m}`), ...motionFindings(rules, all));
    const glass = rules.filter((d) => !d.conditions.some((c) => !c.startsWith('@supports')));
    const tintValue = last(glass, (d) => /^background(-color)?$/.test(d.name));
    const inside = all.filter((d) => d.name === 'color' && !d.conditions.some((c) => !c.startsWith('@supports')) && isInside(d.selector, selector));
    const elsewhere = all.filter((d) => /^(color|background(-color)?)$/.test(d.name) && (d.selector === selector || isInside(d.selector, selector)) && d.conditions.some((c) => !c.startsWith('@supports') && !/prefers-reduced-|prefers-contrast|forced-colors|print/.test(c)));
    unmeasured.push(...new Set(elsewhere.map((d) => `${d.selector}: its colours under ${d.conditions.filter((c) => !c.startsWith('@supports')).join(' ')} are not measured: set a token there, and the token is measured in that theme`)));
    const texts = [[selector, last(glass, (d) => d.name === 'color')], ...[...new Map(inside.map((d) => [d.selector, d.value]))]];
    for (const [theme, tokens] of themes) {
      for (const [where, textValue] of texts) {
        const tint = colourIn(tokens, tintValue);
        const text = colourIn(tokens, textValue);
        if (!tint || !text || text.alpha < 1) {
          unmeasured.push(`[${theme}] ${where}: cannot read ${!tint ? `the background (${tintValue ?? 'none set'})` : `an opaque text colour (${textValue ?? 'none set on this rule'})`}`);
          continue;
        }
        const m = measure(tint, text, limits);
        (m.ok ? passed : findings).push(`[${theme}] ${where}: ${m.text}`);
      }
    }
  }
  return { findings, unmeasured, passed };
}

// ---------- main ----------

function parseArgs(args) {
  const opts = { files: [], over: DEFAULT_OVER.join(','), min: '4.5' };
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (!a.startsWith('--')) { opts.files.push(a); continue; }
    if (!['--tint', '--text', '--over', '--min', '--lowered-by'].includes(a)) throw new Error(`unknown option ${a}`);
    if (args[i + 1] === undefined) throw new Error(`${a} needs a value`);
    opts[a.slice(2)] = args[i += 1];
  }
  const read = (value, what, opaque) => {
    const c = parseCssColor(value ?? '');
    if (!c || c.outOfGamut || (opaque && c.alpha < 1)) throw new Error(`${what} "${value ?? ''}" is not ${opaque ? 'an opaque' : 'a'} colour this script can read`);
    return c;
  };
  const min = Number(opts.min);
  if (!(min >= 1 && min <= 21)) throw new Error('--min must be a ratio between 1 and 21');
  const [person, date, ...why] = (opts['lowered-by'] ?? '').split(',').map((x) => x.trim());
  const lowering = min < 4.5 ? readLowering({ person, date, reason: why.join(', ') }) : null;
  if (min < 4.5 && !lowering) throw new Error(`--min ${min} is below the 4.5:1 of WCAG 2.2 SC 1.4.3; a lower minimum needs --lowered-by 'person, YYYY-MM-DD, reason'`);
  const limits = { min, lowering, over: opts.over.split(/,(?![^(]*\))/).map((o) => read(o, 'background', true).rgb) };
  if (opts.tint) return { limits, tint: read(opts.tint, 'tint', false), text: read(opts.text, 'text colour', true) };
  if (opts.files.length === 0) throw new Error("usage: check-glass.mjs <styles.css ...> | --tint 'rgb(255 255 255 / .7)' --text '#111' [--over '#000,#fff'] [--min 4.5]");
  return { limits, files: opts.files };
}

function main(argv) {
  try {
    const { limits, tint, text, files } = parseArgs(argv.slice(2));
    if (limits.lowering) console.log(visibleLine(`LOWERED  ${limits.min}:1 instead of 4.5:1, ${describeLowering(limits.lowering)}`));
    if (tint) {
      const m = measure(tint, text, limits);
      console.log(visibleLine(`${m.ok ? 'pass' : 'FAIL'}  ${m.text}`));
      return m.ok ? 0 : 1;
    }
    const r = checkFiles(files, limits);
    r.findings.forEach((f) => console.error(visibleLine(`FAIL  ${f}`)));
    r.unmeasured.forEach((u) => console.error(visibleLine(`NOT MEASURED  ${u}`)));
    r.passed.forEach((p) => console.log(visibleLine(`pass  ${p}`)));
    return r.findings.length ? 1 : r.unmeasured.length ? 2 : 0;
  } catch (e) {
    console.error(visibleLine(`could not measure: ${e.message}`));
    return 2;
  }
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv);
