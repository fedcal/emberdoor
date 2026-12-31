#!/usr/bin/env node
// Emberdoor: holds the colours proposed from a written brief to what the brief says.
// Apache-2.0. Node >= 22, standard library only.
//
// Usage: node check-seeds.mjs <brief.md> [--seeds seeds.json]
//
// Alone it lists the sentences of the brief that can be answered. With --seeds it checks the proposal:
//   { "seeds": [ { "colour": "#0f6e84", "answers": "<a sentence of the brief, as written>", "reason": "..." }, ... ],
//     "avoid": [ { "colour": "red", "answers": "<the sentence that asks for it>" } ] }
//
// Whether a colour suits a feeling is a judgement, and stays one: the script checks that each colour answers
// something that was really written, that no colour to avoid came back, and that the choices differ.
//
// Exit codes: 0 clean, 1 findings, 2 nothing usable in the brief (one question is printed) or unreadable input.

import { readFileSync } from 'node:fs';
import process from 'node:process';
import { isMain, parseCssColor } from '../../design-tokens/scripts/check-token-contrast.mjs';
import { colourClaims } from './check-colour-claims.mjs';
import { separation, toHex, toOklch } from './palette-color.mjs';
import { flat as oneLine } from '../../../lib/printable.mjs';

const QUESTION = 'QUESTION  Who will use it, and how should they feel when it opens?';
const APART = 0.08; // the same distance check-palette.mjs asks of two states
/** [hue range in OKLCH degrees, least strength, greatest lightness, greatest strength]. Emberdoor's judgement of where a name ends. */
const NAMES = {
  red: [[8, 38], 0.08], orange: [[38, 75], 0.08], yellow: [[75, 118], 0.08], green: [[118, 170], 0.05], teal: [[170, 222], 0.04],
  blue: [[222, 280], 0.05], purple: [[280, 325], 0.05], pink: [[325, 368], 0.05], brown: [[30, 85], 0.03, 0.55], grey: [[0, 360], 0, 1, 0.03], black: [[0, 360], 0, 0.25, 0.05],
};
const uncomment = (s) => s.replace(/<!--[\s\S]*?(-->|$)/g, ' ');
const flat = (s) => s.replace(/[*_`>#]/g, ' ').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
const wordsIn = (s) => (s.match(/\p{L}{2,}/gu) ?? []).length;
const EMPTY_PLACE = /\b(tbd|todo|to be defined|lorem ipsum|da definire)\b|<[^>]*>|\[[^\]]*\]\s*$|\.\.\.\s*$|…\s*$|_{3,}/i;

/** Sentences somebody wrote: no headings, no comments, no empty places of a template. */
export function sentences(brief) {
  return uncomment(brief.replace(/\r\n/g, '\n')).replace(/^\s*#.*$/gm, '\n')
    .split(/\n\s*\n|\n(?=\s*[-*|]\s)|(?<=[.!?])\s+/)
    .filter((s) => !EMPTY_PLACE.test(s)).map(flat)
    .filter((s) => wordsIn(s.replace(/^[^:]{0,40}:\s*/, '')) >= 2 && wordsIn(s) >= 3);
}

function isNamed(hex, name) {
  const [[from, to], weakest, lightest = 1, strongest = 1] = NAMES[name];
  const { l, c, h } = toOklch(hex);
  const turned = h < from && to > 360 ? h + 360 : h;
  return turned >= from && turned < to && c >= weakest && c <= strongest && l <= lightest;
}

/** What is wrong with a quotation, or null. A part of a sentence counts from three words. */
function quoteProblem(written, quote) {
  if (typeof quote !== 'string' || !flat(quote)) return 'names no sentence of the brief';
  const q = flat(quote);
  return written.some((s) => s === q || (wordsIn(q) >= 3 && s.includes(q))) ? null : `quotes ${JSON.stringify(q.slice(0, 80))}, which is not in the brief`;
}

function barredBy(colour) {
  const name = String(colour).toLowerCase();
  if (Object.hasOwn(NAMES, name)) return (hex) => isNamed(hex, name);
  const c = parseCssColor(String(colour));
  if (!c || c.outOfGamut) throw new Error(`avoid: "${colour}" is neither one of ${Object.keys(NAMES).join(', ')} nor a colour`);
  return (hex) => separation(hex, toHex(c.rgb)) < APART;
}

/** `{ findings, seeds }` for a proposal. */
export function checkSeeds(brief, { seeds, avoid = [] }) {
  if (!Array.isArray(seeds) || !Array.isArray(avoid)) throw new Error('"seeds" and "avoid" must be lists');
  const written = sentences(brief);
  const findings = seeds.length === 2 || seeds.length === 3 ? [] : [`${seeds.length} seed(s): propose two or three, so that there is a choice`];
  const read = seeds.map((s) => {
    const c = parseCssColor(String(s.colour ?? ''));
    if (!c || c.alpha < 1 || c.outOfGamut) throw new Error(`"${s.colour}" is not an opaque sRGB colour`);
    return { ...s, hex: toHex(c.rgb) };
  });
  const barred = avoid.map((a) => ({ name: a.colour, hits: barredBy(a.colour), wrong: quoteProblem(written, a.answers) }));
  for (const b of barred) if (b.wrong) findings.push(`avoid ${b.name}: ${b.wrong}`);
  for (const s of read) {
    const wrong = quoteProblem(written, s.answers);
    if (wrong) findings.push(`${s.hex}: ${wrong}`);
    if (!s.reason?.trim()) findings.push(`${s.hex}: gives no reason`);
    for (const b of barred) if (b.hits(s.hex)) findings.push(`${s.hex}: is ${b.name}, which the brief wants to avoid`);
    if (colourClaims(s.reason ?? '').some((c) => !c.sourced)) findings.push(`${s.hex}: the reason says what a colour means in a culture and gives no source with the day it was read`);
  }
  read.forEach((a, i) => read.slice(i + 1).forEach((b) => { if (separation(a.hex, b.hex) < APART) findings.push(`${a.hex} and ${b.hex}: too close to be two choices`); }));
  return { findings, seeds: read };
}

function main(argv) {
  try {
    const args = argv.slice(2);
    const at = args.indexOf('--seeds');
    const file = at < 0 ? null : args.splice(at, 2)[1];
    if (args.length !== 1 || args[0].startsWith('--') || (at >= 0 && !file)) throw new Error('usage: check-seeds.mjs <brief.md> [--seeds seeds.json]');
    const brief = readFileSync(args[0], 'utf8');
    const usable = sentences(brief);
    if (!usable.length) { console.error(`The brief says nothing a colour could answer. Ask this, and wait:\n${QUESTION}`); return 2; }
    if (!file) { usable.forEach((s, i) => console.log(oneLine(`${i + 1}. ${s}`))); console.log('Quote one of these, as written, for each colour you propose.'); return 0; }
    const { findings, seeds } = checkSeeds(brief, JSON.parse(readFileSync(file, 'utf8')));
    findings.forEach((f) => console.error(oneLine(`FINDING  ${f}`)));
    if (!findings.length) for (const s of seeds) console.log(`${oneLine(s.hex)}  answers ${oneLine(JSON.stringify(flat(s.answers)))}\n  next: node generate-palette.mjs --seed '${oneLine(s.hex)}' --preview options.html`);
    return findings.length ? 1 : 0;
  } catch (e) {
    console.error(oneLine(`could not check: ${e.message}`));
    return 2;
  }
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv);
