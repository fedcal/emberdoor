#!/usr/bin/env node
/**
 * Measures src/ui/palette.mjs with the checker of Emberdoor's own design-palette skill.
 *
 *   node desktop/scripts/check-palette.mjs [--all] [--manifest out.json]
 *
 * `--all` prints every pair in every theme. `--manifest` writes the file that the skill's own
 * check-palette.mjs reads, so that anyone can repeat the measure without this script.
 * Exit codes are the checker's: 0 clean, 1 findings, 2 something could not be measured.
 */
import { writeFileSync } from 'node:fs';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { checkPalette, printReport } from '../../plugins/emberdoor-dev/skills/design-palette/scripts/check-palette.mjs';
import { CUES, PALETTE } from '../src/ui/palette.mjs';

export const STATES = ['success', 'danger', 'warning', 'info', 'neutral', 'unmeasured', 'demo'];
export const ENVIRONMENTS = ['env-development', 'env-acceptance', 'env-production'];
const SURFACES = ['surface-default', 'surface-sunken', 'surface-raised', 'surface-overlay'];
const AA = 4.5;
const AAA = 7;
const EDGE = 3;
const HIGH_CONTRAST = { text: AAA, 'non-text': AA };

const on = (foregrounds, backgrounds, kind) => foregrounds.flatMap((foreground) => backgrounds.map((background) => ({ foreground, background, kind, min: kind === 'text' ? AA : EDGE })));

/** Every pair the screens put together. A new combination in a screen is added here first. */
export const PAIRS = [
  ...on(['text-default', 'text-muted', 'text-subtle', 'text-link'], SURFACES, 'text'),
  ...on(['text-default', 'text-muted', 'text-link'], ['surface-selected'], 'text'),
  ...on(['text-on-accent'], ['action-primary', 'action-primary-hover', 'action-primary-active', 'surface-accent'], 'text'),
  ...on(['text-muted'], ['action-disabled'], 'text'),
  ...on(['text-on-text-selection'], ['surface-text-selection'], 'text'),
  ...on(['action-primary', 'action-primary-hover', 'action-primary-active', 'border-strong', 'border-selected', 'focus-ring'], SURFACES, 'non-text'),
  ...on(['border-selected', 'focus-ring'], ['surface-selected'], 'non-text'),
  ...STATES.flatMap((tone) => [
    ...on([`text-${tone}`], [`surface-${tone}-subtle`, ...SURFACES], 'text'),
    ...on(['text-default'], [`surface-${tone}-subtle`], 'text'),
    ...on([`text-on-${tone}`], [`surface-${tone}`], 'text'),
    ...on([`surface-${tone}`, `border-${tone}`], [`surface-${tone}-subtle`, ...SURFACES], 'non-text'),
  ]),
  // A place is read from its name, its bars and its edge. Its fill says nothing alone, so it is not compared with the states.
  ...ENVIRONMENTS.flatMap((place) => [...on([`text-on-${place}`], [`surface-${place}`], 'text'), ...on([`border-${place}`], SURFACES, 'non-text')]),
];

const EXEMPT = [
  { foreground: 'text-disabled', background: 'action-disabled', why: 'inactive control (SC 1.4.3); the kit writes with text-muted, which is measured' },
  { foreground: 'border-default', background: 'surface-raised', why: 'decorative line; the edge of a control uses border-strong' },
  { foreground: 'border-subtle', background: 'surface-raised', why: 'decorative line' },
];

/** A word on a state's own fill in a high contrast theme is a mark, not a sentence: 4.5:1. An environment's name keeps 7:1. */
const isMark = ({ foreground }) => STATES.some((state) => foreground === `text-on-${state}`);
const cue = (tone) => ({ icon: CUES[tone].mark, shape: CUES[tone].shape, label: tone });
const ACCENT = { solid: 'action-primary', cue: { icon: 'none', shape: 'button or underline', label: 'the action itself' } };

/** The manifest of one theme: high contrast themes have their own, higher, limits. */
export function manifestOf(theme, palette = PALETTE) {
  const high = theme.startsWith('hc');
  const pairs = PAIRS.map((pair) => (high ? { ...pair, min: isMark(pair) ? AA : HIGH_CONTRAST[pair.kind] } : pair));
  const states = { ...Object.fromEntries(STATES.map((tone) => [tone, { solid: `surface-${tone}`, cue: cue(tone) }])), accent: ACCENT };
  return { tokens: { [theme]: palette[theme] }, pairs, states, separation: { min: 0.08 }, exempt: EXEMPT };
}

export function measure(theme, palette = PALETTE) {
  const manifest = manifestOf(theme, palette);
  return checkPalette(new Map([[theme, new Map(Object.entries(manifest.tokens[theme]))]]), manifest);
}

function main(args) {
  const out = args.includes('--manifest') ? args[args.indexOf('--manifest') + 1] : null;
  const codes = Object.keys(PALETTE).map((theme) => {
    const report = measure(theme);
    console.log(`\n== ${theme} ==`);
    if (args.includes('--all')) for (const r of report.contrast) console.log(`${r.status}  ${r.ratio.toFixed(2)}:1  needs ${r.min}  ${r.ratio >= AAA ? 'AAA' : '   '}  ${r.foreground} on ${r.background}`);
    printReport(report);
    const text = report.contrast.filter((r) => PAIRS.some((p) => p.kind === 'text' && p.foreground === r.foreground && p.background === r.background));
    console.log(`text pairs at 7:1 or more (AAA): ${text.filter((r) => r.ratio >= AAA).length} of ${text.length}`);
    if (out) writeFileSync(out.replace(/\.json$/, `.${theme}.json`), JSON.stringify(manifestOf(theme), null, 2));
    return report.code;
  });
  return codes.includes(1) ? 1 : Math.max(...codes);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
