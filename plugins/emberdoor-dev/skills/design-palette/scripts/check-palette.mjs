#!/usr/bin/env node
// Emberdoor: checks a palette, whoever made it.
// Apache-2.0. Node >= 22, standard library only.
//
// Usage:
//   node check-palette.mjs [tokens.css ...] --manifest tokens.manifest.json [--json report.json]
//
// The manifest is the one check-token-contrast.mjs reads, with the states added. The values come from
// the stylesheets, or from "tokens": { "<theme>": { "<name>": "<colour>" } } in the manifest when the
// product has no CSS. Three things are checked, in every theme:
//   1. contrast of each declared pair (WCAG 2.2 SC 1.4.3, 1.4.11, 1.4.6);
//   2. the distance between every two state colours, as seen with typical vision and with three
//      simulated deficiencies;
//   3. that each state has a cue besides its colour, and no two share all of them (SC 1.4.1).
//
// Exit codes: 0 clean, 1 findings, 2 nothing found wrong but something could not be measured.

import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { visibleLine } from '../../../lib/printable.mjs';
import {
  readThemes, resolve, parseCssColor, measureAll, measurePair, describeResult, showRatio, isMain, readLowering, describeLowering, describeLowered,
} from '../../design-tokens/scripts/check-token-contrast.mjs';
import { toHex, separation, VISIONS } from './palette-color.mjs';

/**
 * No standard sets this number. It is Emberdoor's default: common pairs of red and green at a similar
 * lightness measure about 0.05 for simulated deutan vision, and sets made to be told apart stay above
 * 0.085. A project sets its own with "separation": { "min": ... }.
 */
export const DEFAULT_SEPARATION = 0.08;

const NAMES = { typical: 'typical vision', protan: 'simulated protan vision', deutan: 'simulated deutan vision', tritan: 'simulated tritan vision' };
const pairsOf = (list) => list.flatMap((a, i) => list.slice(i + 1).map((b) => [a, b]));

function stateHex(tokens, value) {
  const r = resolve(new Map([...tokens, ['(value)', value]]), tokens.has(value) ? value : '(value)');
  const colour = r.error ? null : parseCssColor(r.value);
  if (value.startsWith('--') && !tokens.has(value)) return { error: `undefined token ${value}` };
  if (!colour || colour.alpha < 1 || colour.outOfGamut) return { error: `${value} is not an opaque sRGB colour this script can read` };
  return { hex: toHex(colour.rgb) };
}

/** Distances between every two states, per theme and per vision. */
export function measureSeparation(themes, states, { min = DEFAULT_SEPARATION, role = 'solid' } = {}) {
  const rows = [];
  for (const [theme, tokens] of themes) {
    const read = Object.entries(states).map(([name, s]) => ({ name, ...(typeof s[role] === 'string' ? stateHex(tokens, s[role]) : { error: `no "${role}" colour` }) }));
    for (const s of read.filter((x) => x.error)) rows.push({ theme, states: [s.name], status: 'not-measured', reason: s.error });
    for (const [a, b] of pairsOf(read.filter((x) => x.hex))) {
      for (const vision of VISIONS) {
        const distance = separation(a.hex, b.hex, vision);
        rows.push({ theme, states: [a.name, b.name], vision, distance, min, status: distance >= min ? 'pass' : 'fail' });
      }
    }
  }
  return rows;
}

/** States that depend on colour alone (SC 1.4.1). */
export function checkCues(states) {
  const entries = Object.entries(states).map(([name, s]) => ({ name, cue: s.cue ?? {} }));
  const filled = (v) => typeof v === 'string' && v.trim() !== '';
  const has = ({ cue }) => filled(cue.icon) || filled(cue.shape) || filled(cue.label);
  if (!entries.some(has)) return { notMeasured: 'no state declares a cue (icon, shape, label), so dependence on colour alone is unknown', findings: [] };
  const key = ({ cue }) => [cue.icon, cue.shape, cue.label].map((v) => (filled(v) ? v.trim().toLowerCase() : '')).join('|');
  return {
    findings: [
      ...entries.filter((e) => !has(e)).map((e) => `${e.name} has no cue besides its colour`),
      ...pairsOf(entries.filter(has)).filter(([a, b]) => key(a) === key(b)).map(([a, b]) => `${a.name} and ${b.name} have the same icon, shape and label: only colour tells them apart`),
    ],
  };
}

/** Everything this script knows about a palette, without printing. */
export function checkPalette(themes, manifest) {
  const limits = manifest.separation ?? {};
  const min = limits.min ?? DEFAULT_SEPARATION;
  const states = manifest.states ?? {};
  const unmeasured = [];
  if (themes.size === 0) unmeasured.push('there is no theme to read');
  if (!Array.isArray(manifest.pairs) || manifest.pairs.length === 0) unmeasured.push('contrast: the manifest declares no pairs');
  if (Object.keys(states).length < 2) unmeasured.push('separation: "states" in the manifest must name at least two states');
  const lowering = typeof min === 'number' && min < DEFAULT_SEPARATION ? readLowering(limits.loweredBy ?? manifest.loweredBy) : null;
  const unrecorded = typeof min === 'number' && min < DEFAULT_SEPARATION && !lowering;
  const limitOk = typeof min === 'number' && min > 0 && !unrecorded;
  if (!(typeof min === 'number' && min > 0)) unmeasured.push('separation: "min" must be a number above 0');
  else if (unrecorded) unmeasured.push(`separation: "min" ${min} is below Emberdoor's default ${DEFAULT_SEPARATION}; a lower limit needs "loweredBy": { "person", "date", "reason" }`);
  const contrast = unmeasured.some((u) => u.startsWith('contrast')) ? [] : measureAll(themes, manifest);
  const apart = limitOk ? measureSeparation(themes, states, { ...limits, min }) : [];
  const cues = Object.keys(states).length ? checkCues(states) : { findings: [] };
  if (cues.notMeasured) unmeasured.push(cues.notMeasured);
  const exempt = [...themes].flatMap(([theme, tokens]) => (manifest.exempt ?? []).map((p) => ({ theme, ...p, ...measurePair(tokens, p) })));
  const findings = contrast.filter((r) => r.status === 'fail').length + apart.filter((r) => r.status === 'fail').length + cues.findings.length;
  const gaps = unmeasured.length + [...contrast, ...apart].filter((r) => r.status === 'not-measured').length;
  const lowered = [
    ...contrast.filter((r) => r.lowered).map(describeLowered),
    ...(lowering ? [`LOWERED  separation: ${min} instead of ${DEFAULT_SEPARATION}, ${describeLowering(lowering)}`] : []),
  ];
  return { contrast, separation: apart, cues: cues.findings, exempt, unmeasured, lowered, code: findings ? 1 : gaps ? 2 : 0 };
}

/** The longest line printed: a manifest may name many states. */
const LINE = 4_000;

const smallest = (rows) => rows.filter((r) => r.distance !== undefined).reduce((m, r) => (!m || r.distance < m.distance ? r : m), null);

export function printReport(report, print = console.log, printError = console.error) {
  const [out, err] = [print, printError].map((to) => (line) => to(visibleLine(line, LINE)));
  for (const r of report.contrast) if (r.status !== 'pass') err(describeResult(r));
  for (const r of report.separation) {
    if (r.status === 'fail') err(`TOO CLOSE  [${r.theme}] ${r.states.join(' and ')}, ${NAMES[r.vision]}: ${r.distance.toFixed(3)} is below ${r.min}`);
    if (r.status === 'not-measured') err(`NOT MEASURED  [${r.theme}] ${r.states[0]}: ${r.reason}`);
  }
  for (const c of report.cues) err(`COLOUR ALONE  ${c}  [WCAG 2.2 SC 1.4.1 Use of Color (A)]`);
  for (const u of report.unmeasured) err(`NOT MEASURED  ${u}`);
  for (const l of report.lowered ?? []) out(l);
  for (const e of report.exempt) out(`exempt  [${e.theme}] ${e.foreground} on ${e.background}: ${e.error ?? `${showRatio(e.ratio)}:1`} (${e.why ?? 'no reason given'})`);
  for (const theme of new Set(report.separation.map((r) => r.theme))) {
    const line = VISIONS.map((v) => [v, smallest(report.separation.filter((r) => r.theme === theme && r.vision === v))])
      .filter(([, r]) => r).map(([v, r]) => `${v} ${r.distance.toFixed(3)} (${r.states.join('/')})`).join(', ');
    if (line) out(`closest states [${theme}]: ${line}`);
  }
  const count = (rows, s) => rows.filter((r) => r.status === s).length;
  out(`contrast: ${count(report.contrast, 'pass')} of ${report.contrast.length} pass | separation: ${count(report.separation, 'pass')} of ${report.separation.length} pass | colour alone: ${report.cues.length} findings`);
  out('Cues are declared in the manifest, not seen on the page: look at the page to check that each one is there.');
  out('The deficiencies are simulated with models (protan and deutan: Machado et al. 2009; tritan: Brettel et al. 1997). Distances are between solid fills and do not replace a test with people.');
}

function parseArgs(args) {
  const opts = { files: [], manifest: null, json: null };
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--manifest' || a === '--json') {
      if (args[i + 1] === undefined) throw new Error(`${a} needs a value`);
      opts[a.slice(2)] = args[i += 1];
    } else if (a.startsWith('--')) throw new Error(`unknown option ${a}`);
    else opts.files.push(a);
  }
  if (!opts.manifest) throw new Error('usage: check-palette.mjs [tokens.css ...] --manifest tokens.manifest.json [--json report.json]');
  return opts;
}

function main(argv) {
  let opts;
  let manifest;
  let themes;
  try {
    opts = parseArgs(argv.slice(2));
    manifest = JSON.parse(readFileSync(opts.manifest, 'utf8'));
    themes = opts.files.length
      ? readThemes(opts.files).themes
      : new Map(Object.entries(manifest.tokens ?? {}).map(([t, v]) => [t, new Map(Object.entries(v))]));
  } catch (e) {
    console.error(visibleLine(`could not measure: ${e.message}`));
    return 2;
  }
  const report = checkPalette(themes, manifest);
  printReport(report);
  if (opts.json) writeFileSync(opts.json, JSON.stringify(report, null, 2));
  return report.code;
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv);
