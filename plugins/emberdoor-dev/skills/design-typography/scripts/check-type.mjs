#!/usr/bin/env node
// Emberdoor: measures what can be measured about type, and says what cannot.
// Apache-2.0. Node >= 22, standard library only. No install, no network.
//
// Usage: node check-type.mjs <folder, stylesheet or template> [more ...] [--manifest type.manifest.json]
//        node check-type.mjs --manifest type.manifest.json      a product with no stylesheet, by "values"
//
// The manifest is optional next to the files: "fonts" (a licence row for each font), "reading" (the selectors
// of reading text), "limits" (a house rule changed by the project), "values" (type with no stylesheet).
// references/measures.md explains each number.
//
// Every limit here is a house rule of Emberdoor, not a standard. The one line that cites a standard is ZOOM.
//
// Exit codes: 0 clean, 1 findings, 2 nothing found wrong but something could not be measured.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { visibleLine } from '../../../lib/printable.mjs';
import { isMain } from '../../design-tokens/scripts/check-token-contrast.mjs';
import { readSources } from '../../design-direction/scripts/read-sources.mjs';
import { modelFromSources, modelFromValues } from './type-model.mjs';

export const LIMITS = {
  families: 2, // text families; code and icon fonts are counted apart
  step: 1.1, // each size is at least this many times the one before
  range: 1.5, // the largest size is at least this many times the body text
  lineLength: 80, // characters; the figure SC 1.4.8 (AAA) names, used here as a house limit
  lineHeight: 1.4, // of reading text
};

const TASTE = [
  'LEFT TO A PERSON  no script can tell you:',
  '  whether the typeface suits this business, and whether the two families look well together;',
  '  whether the page is pleasant to read: read a full paragraph aloud from a phone;',
  '  whether the emphasis falls on what matters: look at the page for five seconds and say what you saw.',
];

/** One line for the places that share a result: `h2, h3 and 4 more`. */
function grouped(items, say) {
  const groups = new Map();
  for (const i of items) groups.set(say(i), [...(groups.get(say(i)) ?? []), i.where ?? i.name]);
  return [...groups].map(([text, places]) => ({ text, places: `${places.slice(0, 3).join(', ')}${places.length > 3 ? ` and ${places.length - 3} more` : ''}` }));
}

const px = (v) => `${Math.round(v * 10) / 10}px`;
const times = (v) => `${(Math.floor(v * 100 + 1e-6) / 100).toFixed(2)} times`; // cut, so that 1.099 never prints as 1.10
const PAIRS_SHOWN = 6;

function judgeFamilies({ families, shipped }, limits, fonts) {
  const role = (name) => fonts.find((f) => same(f.family, name))?.role;
  const text = families.filter((f) => (role(f.name) ?? f.kind) === 'text');
  if (families.length === 0) return { unmeasured: [`families: no font-family was found${shipped.length ? ' in a rule, only fonts that are loaded' : ''}`] };
  return text.length > limits.families
    ? { findings: [`FAMILIES  ${text.length} text families (${text.map((f) => f.name).join(', ')}), at most ${limits.families}: keep the one that carries the character and one for reading`] } : {};
}

const same = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();
const NOT_A_LICENCE = /^(?:|free|unknown|none|n\/?a|tbd|todo|yes|ok|\?{1,5})$/i;

function judgeLicences({ families, shipped, services }, fonts) {
  const row = (name) => fonts.find((f) => same(f.family, name));
  const complete = (r) => r && !NOT_A_LICENCE.test(String(r.licence ?? '').trim()) && /\S{4}/.test(r.source ?? '');
  const elsewhere = families.filter((f) => !f.installed && !shipped.some((s) => same(s, f.name)) && !complete(row(f.name)));
  return {
    findings: shipped.filter((name) => !complete(row(name)))
      .map((name) => `LICENCE  "${name}" is sent to visitors and has ${row(name) ? 'an incomplete licence row' : 'no licence row'}: add { "family", "licence", "source" } under "fonts" in type.manifest.json, read from the font's own licence`),
    unmeasured: [
      ...elsewhere.map((f) => `the licence of "${f.name}": it is named and nothing here loads it. Add the page or stylesheet that does, or its row in the manifest`),
      ...services.map((s) => `the fonts behind ${s}: the address does not name them`),
    ],
  };
}

/** Steps between neighbours, and the distance from the body text to the largest size, in one view. */
function judgeView(sizes, body, limits) {
  const out = [];
  const close = [];
  const distinct = [];
  for (const s of [...sizes].sort((a, b) => a.px - b.px)) if (!distinct.length || s.px - distinct.at(-1).px >= 0.05) distinct.push(s);
  distinct.slice(1).forEach((s, i) => {
    const before = distinct[i];
    if (s.px / before.px < limits.step - 1e-6) close.push(`${px(before.px)} (${before.where}) and ${px(s.px)} (${s.where}), ${times(s.px / before.px)}`);
  });
  if (close.length) out.push(`sizes too close to look different, less than ${limits.step} times apart: ${close.slice(0, PAIRS_SHOWN).join('; ')}${close.length > PAIRS_SHOWN ? `; and ${close.length - PAIRS_SHOWN} more pairs` : ''}. Use one size of each pair`);
  const largest = distinct.at(-1);
  if (largest.px / body < limits.range - 1e-6) out.push(`the largest text, ${px(largest.px)} (${largest.where}), is ${times(largest.px / body)} the body text of ${px(body)}, at least ${limits.range}: headings do not stand out`);
  return out;
}

function judgeScale({ sizes, body }, limits) {
  const view = (end) => sizes.filter((s) => s[end]).map((s) => ({ px: s[end], where: s.where }));
  const views = [view('small'), view('large')];
  const enough = views.filter((v) => new Set(v.map((s) => s.px)).size >= 2);
  if (enough.length === 0) return { unmeasured: ['the scale: fewer than two font sizes were found that can be compared'] };
  const bodyAt = (end) => sizes.find((s) => s.where === 'body')?.[end] ?? body;
  const [small, large] = [judgeView(views[0], bodyAt('small'), limits), judgeView(views[1], bodyAt('large'), limits)];
  const both = small.filter((f) => large.includes(f));
  return { findings: [
    ...both.map((f) => `SCALE  ${f}`),
    ...small.filter((f) => !both.includes(f)).map((f) => `SCALE  on small screens ${f}`),
    ...large.filter((f) => !both.includes(f)).map((f) => `SCALE  on large screens ${f}`),
  ] };
}

function judgeLineLength({ widths, pageWidths }, limits) {
  const over = (w) => w.characters.least > limits.lineLength;
  const say = (w) => `holds at least ${Math.floor(w.characters.least)} characters a line, about ${Math.round(w.characters.about)}`;
  if (widths.length) return { findings: grouped(widths.filter(over), say).map((g) => `LINE LENGTH  ${g.places}: ${g.text}; at most ${limits.lineLength}: give reading text a narrower max-width`) };
  if (pageWidths.some((w) => !over(w))) return {};
  return { unmeasured: [`line length: no rule for reading text sets a max-width${pageWidths.length ? ` (${pageWidths[0].where} ${say(pageWidths[0])}, but the text in it may be narrower)` : ''}. Set one, or name the selectors under "reading" in the manifest`] };
}

function judgeHeadings({ headings }) {
  const known = headings.filter((h) => Number.isFinite(h.above) && Number.isFinite(h.below));
  if (known.length === 0) return { unmeasured: ['the space around headings: no h2 to h6 has margins that can be read here, so the layout may set it'] };
  return { findings: grouped(known.filter((h) => h.above <= h.below), (h) => `${px(h.above)} above and ${px(h.below)} below`)
    .map((g) => `HEADING SPACE  ${g.places}: ${g.text}, with the paragraphs around it. A heading belongs to the text under it, so give it more space above`) };
}

const judgeLineHeight = ({ lineHeights, noLineHeight = [] }, limits) => ({ unmeasured: noLineHeight.length ? [`line height: ${noLineHeight.slice(0, 4).join(', ')}${noLineHeight.length > 4 ? ` and ${noLineHeight.length - 4} more` : ''} ${noLineHeight.length > 1 ? 'have' : 'has'} none that can be read here, and a browser then uses about 1.2. Set a number on the body`] : [], findings: grouped(lineHeights.filter((h) => h.value < limits.lineHeight), (h) => `${Math.round(h.value * 100) / 100}`).map((g) => `LINE HEIGHT  ${g.places}: ${g.text}, at least ${limits.lineHeight} for text that is read in lines`) });

const judgeZoom = ({ zoom }) => ({ findings: zoom.map((z) => `ZOOM  ${z.where}: font-size ${z.value} follows the window only, so zooming may not enlarge it; add a part in rem  [likely failure of WCAG 2.2 SC 1.4.4 Resize Text (AA), technique F94]`) });

/** Findings and unmeasured parts of a model. */
export function judgeType(model, limits, fonts) {
  const all = [judgeFamilies(model, limits, fonts), judgeLicences(model, fonts), judgeScale(model, limits), judgeZoom(model), judgeLineLength(model, limits), judgeHeadings(model), judgeLineHeight(model, limits)];
  return { findings: all.flatMap((r) => r.findings ?? []), unmeasured: [...model.unmeasured, ...all.flatMap((r) => r.unmeasured ?? [])] };
}

function readLimits(changed = {}) {
  for (const [name, value] of Object.entries(changed)) {
    if (!Object.hasOwn(LIMITS, name)) throw new Error(`no limit is called "${name}"; there are ${Object.keys(LIMITS).join(', ')}`);
    if (!Number.isFinite(value) || value <= 0) throw new Error(`the limit "${name}" must be a number above zero`);
  }
  return { ...LIMITS, ...changed };
}

function parseArgs(args) {
  const opts = { paths: [], manifest: null };
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--manifest') {
      if (args[i + 1] === undefined) throw new Error('--manifest needs a file');
      opts.manifest = args[i += 1];
    } else if (a.startsWith('--')) throw new Error(`unknown option ${a}`);
    else opts.paths.push(a);
  }
  if (!opts.paths.length && !opts.manifest) throw new Error('usage: check-type.mjs <folder, stylesheet or template> [more ...] [--manifest type.manifest.json]');
  return opts;
}

function readManifest({ paths, manifest }) {
  const beside = paths.map((p) => join(statSync(p).isDirectory() ? p : dirname(p), 'type.manifest.json'));
  const file = manifest ?? beside.find((f) => existsSync(f));
  if (!file) return {};
  try { return JSON.parse(readFileSync(file, 'utf8')) ?? {}; } catch (e) { throw new Error(`${file}: ${e.message}`); }
}

function readModel(paths, manifest) {
  if (paths.length === 0) {
    if (!manifest.values) throw new Error('the manifest has no "values", and no stylesheet was given');
    return modelFromValues(manifest.values);
  }
  const sources = readSources(paths);
  if (sources.pages.length + sources.stylesheets.length === 0) throw new Error('no stylesheet or template was read');
  const model = modelFromSources(sources, Array.isArray(manifest.reading) ? manifest.reading : null);
  return { ...model, notes: [...model.notes, ...sources.notes], unmeasured: [...model.unmeasured, ...sources.unmeasured] };
}

function main(argv) {
  try {
    const opts = parseArgs(argv.slice(2));
    const manifest = readManifest(opts);
    const limits = readLimits(manifest.limits);
    const model = readModel(opts.paths, manifest);
    const { findings, unmeasured } = judgeType(model, limits, Array.isArray(manifest.fonts) ? manifest.fonts : []);
    for (const [name, value] of Object.entries(limits)) if (value !== LIMITS[name]) console.log(visibleLine(`LIMIT  ${name} is ${value} here, by this project; the house rule is ${LIMITS[name]}`));
    findings.forEach((f) => console.error(visibleLine(f)));
    unmeasured.forEach((u) => console.error(visibleLine(`NOT MEASURED  ${u}`)));
    model.notes.forEach((n) => console.log(visibleLine(`note: ${n}`)));
    console.log(visibleLine(`text families: ${model.families.filter((f) => f.kind === 'text').map((f) => f.name).join(', ') || 'none found'} | findings: ${findings.length} | not measured: ${unmeasured.length}`));
    TASTE.forEach((l) => console.log(l));
    return findings.length ? 1 : unmeasured.length ? 2 : 0;
  } catch (e) {
    console.error(visibleLine(`could not measure: ${e.message}`));
    return 2;
  }
}

if (isMain(import.meta.url)) process.exitCode = main(process.argv);
