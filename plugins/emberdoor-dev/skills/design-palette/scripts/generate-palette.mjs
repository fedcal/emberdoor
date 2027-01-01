#!/usr/bin/env node
// Emberdoor: from one brand colour to a palette, as options to choose from.
// Apache-2.0. Node >= 22, standard library only. No install, no network.
//
// Usage:
//   node generate-palette.mjs --seed '#0b5fff'                        compare the options, write nothing
//   node generate-palette.mjs --seed '#0b5fff' --preview options.html  the same, as a page to look at
//   node generate-palette.mjs --seed '#0b5fff' --strategy separated --out src/styles
//        writes palette.css, palette.tokens.json and tokens.manifest.json
//   [--themes light,dark,hc,hc-dark] [--state error=#b3261e ...] [--strict]
//
// Exit codes: 0 done; 1 the palette has a finding check-palette.mjs would report, or, with --strict, a
// given colour had to be adapted; 2 the input cannot be used.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { visibleLine } from '../../../lib/printable.mjs';
import { parseCssColor, isMain, showRatio } from '../../design-tokens/scripts/check-token-contrast.mjs';
import { toHex, toOklch } from './palette-color.mjs';
import { buildPalette, STRATEGIES, THEMES } from './palette-build.mjs';
import { toCss, toDesignTokens, toManifest, toPreview, STATE_TOKENS } from './palette-output.mjs';

const TRADE_OFF = {
  conventional: 'States use the hues people expect; they are only as far apart as the limit asks.',
  harmonised: 'States lean towards the brand hue and look like one family; they are a little less typical.',
  separated: 'States are as far apart as their hues allow, also with a colour-vision deficiency; lightness differs more, so the set looks less even.',
};

function opaque(value, what) {
  const c = parseCssColor(value ?? '');
  if (!c) throw new Error(`the ${what} "${value ?? ''}" is not a colour this script can read: use hex, rgb(), hsl(), oklch(), oklab() or a CSS name`);
  if (c.alpha < 1) throw new Error(`the ${what} "${value}" is translucent: give the opaque colour`);
  if (c.outOfGamut) throw new Error(`the ${what} "${value}" is outside sRGB: give the sRGB version the brand uses on screens`);
  return toHex(c.rgb);
}

function list(value, allowed, what) {
  const items = value.split(',').map((s) => s.trim());
  const wrong = items.filter((i) => !allowed.includes(i));
  if (wrong.length) throw new Error(`unknown ${what} "${wrong[0]}"; use ${allowed.join(', ')}`);
  return [...new Set(items)];
}

function parseArgs(args) {
  const opts = { given: {}, themes: THEMES, strict: false };
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--strict') { opts.strict = true; continue; }
    const value = args[i += 1];
    if (!['--seed', '--strategy', '--out', '--preview', '--themes', '--state'].includes(a)) throw new Error(`unknown option ${a}`);
    if (value === undefined) throw new Error(`${a} needs a value`);
    if (a === '--state') {
      const [name, colour] = value.split('=');
      const [state] = list(name, Object.keys(STATE_TOKENS), 'state');
      opts.given[state] = opaque(colour, `${state} colour`);
    } else opts[a.slice(2)] = value;
  }
  opts.seed = opaque(opts.seed, 'seed');
  if (typeof opts.themes === 'string') opts.themes = list(opts.themes, THEMES, 'theme');
  opts.strategies = !opts.strategy || opts.strategy === 'all' ? STRATEGIES : list(opts.strategy, STRATEGIES, 'strategy');
  if (opts.out && opts.strategies.length !== 1) throw new Error(`--out writes one palette: choose it with --strategy ${STRATEGIES.join(' | ')}`);
  return opts;
}

function describe(p) {
  const { separation: s, contrast: c } = p.summary;
  return `${TRADE_OFF[p.strategy]} Closest states: ${s.states.join(' and ')}, ${s.distance.toFixed(3)} (${s.vision} vision, ${s.theme} theme; the limit is ${s.min}). Tightest contrast: ${showRatio(c.ratio)}:1 where ${c.min}:1 is needed (${c.foreground} on ${c.background}, ${c.theme} theme).`;
}

function printOption(p) {
  const { separation: s, contrast: c, brandLike, byTheme } = p.summary;
  const [first] = Object.keys(p.themes);
  const fills = Object.entries(STATE_TOKENS).map(([name, t]) => `${name} ${p.primitives[p.themes[first][`--color-surface-${t}`]]}`).join('  ');
  console.log(`\n${p.strategy}`);
  console.log(`  ${TRADE_OFF[p.strategy]}`);
  console.log(`  fills [${first}]: ${fills}`);
  console.log(`  closest states: ${s.states.join(' and ')}, ${s.distance.toFixed(3)} (${s.vision} vision, ${s.theme} theme; the limit is ${s.min})`);
  console.log(`  closest distance in each theme: ${Object.entries(byTheme).map(([t, d]) => `${t} ${d.toFixed(3)}`).join(', ')}`);
  console.log(`  tightest contrast: ${showRatio(c.ratio)}:1 where ${c.min}:1 is needed (${c.foreground} on ${c.background}, ${c.theme} theme)`);
  for (const b of brandLike) console.log(`  NOTE  the brand action colour is close to "${b.name}" (${b.distance.toFixed(3)}): a main button will look like that state, so give it a label and keep the state for messages`);
}

function printAdaptations(p) {
  const lines = p.adaptations.map((a) => `  ADAPTED  [${a.theme}] ${a.role}: ${a.seed} reaches ${showRatio(a.ratio)}:1 against ${a.against}, needs ${a.needed}:1; nearest step that passes ${a.used} (distance ${a.distance.toFixed(3)})`);
  if (lines.length) console.log(`\nThe colour you gave is kept as it is. Where it cannot do the job, another token does:\n${lines.join('\n')}`);
}

function main(argv) {
  let opts;
  try { opts = parseArgs(argv.slice(2)); } catch (e) { console.error(visibleLine(`cannot start: ${e.message}`)); return 2; }
  const options = opts.strategies.map((strategy) => buildPalette({ seed: opts.seed, strategy, given: opts.given, themes: opts.themes }));

  console.log(`seed ${opts.seed}, themes ${opts.themes.join(', ')}`);
  if (toOklch(opts.seed).c < 0.02 && opts.strategies.includes('harmonised')) console.log('The seed is a grey: it has no hue to lean towards, so "harmonised" uses the same hues as "conventional".');
  options.forEach(printOption);
  const given = [...new Map(options.flatMap((p) => p.adaptations).map((a) => [`${a.theme} ${a.role} ${a.used}`, a])).values()];
  printAdaptations({ adaptations: given });

  if (opts.preview) { writeFileSync(opts.preview, toPreview(options, describe)); console.log(`\npreview written to ${visibleLine(opts.preview)}`); }
  const failing = options.some((p) => p.summary.code !== 0);
  if (opts.out && failing) console.error(`\nNothing was written to ${visibleLine(opts.out)}: the palette does not pass its own check, so it would look like a finished one.`);
  else if (opts.out) {
    const [p] = options;
    mkdirSync(opts.out, { recursive: true });
    const files = { 'palette.css': toCss(p), 'palette.tokens.json': `${JSON.stringify(toDesignTokens(p), null, 2)}\n`, 'tokens.manifest.json': `${JSON.stringify(toManifest(p), null, 2)}\n` };
    for (const [name, text] of Object.entries(files)) writeFileSync(join(opts.out, name), text);
    console.log(`\nwritten to ${visibleLine(opts.out)}: ${Object.keys(files).join(', ')}`);
  } else console.log('\nNothing was written. Choose with --strategy <name> --out <folder>.');
  if (failing) { console.error('FINDING  at least one option does not pass check-palette.mjs: the colours given leave no room for it'); return 1; }
  return opts.strict && given.length ? 1 : 0;
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv);
