#!/usr/bin/env node
// Measures a set of images from their SVG sources: size, text size on a phone, contrast, safe
// area, rights, figures and whether each export is of the present source. It renders nothing.
//
//   node check-image-set.mjs <folder> [--root <project>] [--on YYYY-MM-DD] [--json] [--stamp]
//
// Exit 0 passed, 1 defects, 2 something could not be measured
// (with both, 1 wins and both lists are printed).
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { checkMedia } from '../lib/channels.mjs';
import { figuresIn } from '../lib/claim-rule.mjs';
import { checkClaimRows } from '../lib/claims.mjs';
import { contrastRatio, showRatio } from '../lib/contrast.mjs';
import { NOTICE } from '../lib/disclosure.mjs';
import { readMedia } from '../lib/media.mjs';
import { visibleLine } from '../lib/printable.mjs';
import { context } from '../lib/publication.mjs';
import { createReport, defect, inside, note, parseArgs, print, program, readJson, unmeasured } from '../lib/report.mjs';
import { checkRights, loadRights } from '../lib/rights.mjs';
import { colour, parseSvg, property, scaleOf, textOf } from '../lib/svg.mjs';
import { startedDirectly } from '../lib/entry.mjs';
import { startingValue } from '../lib/starting-values.mjs';

export const NOT_COVERED = 'whether text fits its box (that needs a browser), what a picture behind text looks like, print colours, '
  + `likeness to other marks, and whether it looks good. ${NOTICE}`;

/** Proposed starting values, not anybody's rule. Both are settings. */
const PHONE_WIDTH = startingValue('phoneWidth');
const MIN_TEXT_PX = startingValue('minTextPx');
/** WCAG 2.2, 1.4.3: 4.5:1, or 3:1 for large text (18 point, or 14 point bold). */
const CONTRAST = { normal: startingValue('contrastNormal'), large: startingValue('contrastLarge') };
const LARGE_PX = { regular: startingValue('largeTextPx'), bold: startingValue('largeBoldTextPx') };
const GENERIC_FONTS = new Set(['serif', 'sans-serif', 'monospace', 'system-ui', 'cursive', 'fantasy', 'ui-sans-serif', 'ui-serif', 'ui-monospace', 'inherit']);

/** Elements whose content and appearance this check reads, or that draw no text and hide none. */
const UNDERSTOOD = new Set(['svg', 'g', 'a', 'text', 'tspan', 'image', 'style', 'use', 'defs', 'title', 'desc', 'metadata', 'rect', 'circle',
  'ellipse', 'line', 'path', 'polygon', 'polyline', 'linearGradient', 'radialGradient', 'stop', 'clipPath']);

/** `0.5` or `50%`; anything else is NaN. */
const alpha = (value) => {
  const found = /^\s*(\d*\.?\d+)\s*(%?)\s*$/.exec(String(value));
  return found ? Number(found[1]) / (found[2] ? 100 : 1) : NaN;
};

const sha = (data) => createHash('sha256').update(data).digest('hex');

/** Every text run and embedded image of the drawing, with what it inherits. */
function walk(node, inherited, out) {
  const scale = scaleOf(node.attrs.transform);
  const given = ['opacity', 'fill-opacity'].map((name) => [name, property(node, name)]).filter(([, v]) => v !== undefined);
  for (const [name, v] of given) if (Number.isNaN(alpha(v))) out.unread.add(`${name} "${v}" is not a number`);
  const opacity = given.reduce((all, [, v]) => all * alpha(v), 1);
  const now = {
    scale: inherited.scale === null || scale === null ? null : inherited.scale * scale,
    size: property(node, 'font-size') ?? inherited.size,
    fill: property(node, 'fill') ?? inherited.fill,
    weight: property(node, 'font-weight') ?? inherited.weight,
    family: property(node, 'font-family') ?? inherited.family,
    opacity: inherited.opacity * opacity,
    owner: node.tag === 'text' ? node : inherited.owner,
    hidden: inherited.hidden || node.tag === 'defs' || property(node, 'display') === 'none',
  };
  if (now.hidden) return out;
  if (!UNDERSTOOD.has(node.tag)) out.unread.add(`<${node.tag}> draws content this check does not read`);
  if (node.tag === 'image') out.images.push(node.attrs.href ?? node.attrs['xlink:href'] ?? '');
  if (node.tag === 'style') out.styled = true;
  if (node.tag === 'use') out.used = true;
  for (const child of node.children) {
    if (child.tag !== '#text') walk(child, now, out);
    else if (now.owner && child.text.trim()) out.runs.push({ ...now, text: child.text.trim() });
  }
  return out;
}

const overlapsOutside = ([x, y, w, h], format, safe) => x < safe.left || y < safe.top
  || x + w > format.width - safe.right || y + h > format.height - safe.bottom;

function checkTextRun(ctx, run, { where, format, entry, phone }) {
  const { report, minPx } = ctx;
  const label = `${where} text "${run.owner.attrs.id ?? run.text.slice(0, 20)}"`;
  const size = /^(\d+(?:\.\d+)?)(?:px)?$/.exec(String(run.size ?? ''))?.[1];
  if (!size || run.scale === null) return unmeasured(report, label, !size ? `font size is not a number of pixels (${run.size ?? 'unset'})` : 'a transform turns, skews or stretches it');
  const px = Number(size) * run.scale * phone;
  if (px < minPx) defect(report, label, `${px.toFixed(1)} px on a ${ctx.phoneWidth} px wide phone, under ${minPx}`);
  if (!entry) return unmeasured(report, label, `no entry in texts for format ${format.id}: give the text an id, a box and the plate behind it`);
  const fg = colour(run.fill ?? 'black');
  const bg = colour(entry.plate);
  if (!bg) return unmeasured(report, label, 'no solid plate declared behind it: contrast over a picture or a gradient is not measured');
  if (!fg || run.opacity < 1) return unmeasured(report, label, fg ? 'the text is translucent' : `colour not handled: ${run.fill}`);
  const bold = run.weight === 'bold' || Number(run.weight) >= 700;
  const need = px >= (bold ? LARGE_PX.bold : LARGE_PX.regular) ? CONTRAST.large : CONTRAST.normal;
  const ratio = contrastRatio(fg, bg);
  if (ratio < need) defect(report, label, `contrast ${showRatio(ratio)}:1, under ${need}:1`);
  return undefined;
}

function checkBoxes(ctx, format, texts, where) {
  const { report } = ctx;
  const safe = format.safeArea;
  if (!safe) { note(report, `${where}: no safe area given, none checked`); return; }
  if (safe.source) note(report, `${where}: safe area read at ${safe.source}`);
  else note(report, `${where}: safe area: chosen by you`);
  const sides = { top: 0, right: 0, bottom: 0, left: 0, ...safe };
  for (const t of texts) {
    if (!Array.isArray(t.box) || t.box.length !== 4) unmeasured(report, `${where} text "${t.id}"`, 'no box [x, y, width, height]');
    else if (overlapsOutside(t.box, format, sides)) defect(report, `${where} text "${t.id}"`, `box ${t.box.join(',')} leaves the safe area`);
  }
}

const numbers = (s) => String(s).match(/\d+(?:\.\d+)?/g) ?? [];

/** Numbers drawn must be a claim or stand in a data file of the set. */
function checkFigures(ctx, drawn, where) {
  const { report, claims, dataText } = ctx;
  const known = new Set([...numbers(dataText), ...claims.flatMap((c) => numbers(c.text))]);
  for (const f of figuresIn(drawn)) {
    const bare = f.fragment.replace(/[^\d.,]/g, '').replace(/[.,]+$/, '');
    // A comma is a thousands separator in one language and the decimal mark in the other.
    const found = bare && [bare.replace(/,/g, ''), bare.replace(',', '.'), bare.replace(/\./g, '')].some((n) => known.has(n));
    const claimed = claims.some((c) => typeof c.text === 'string' && c.text.includes(f.fragment));
    if (!found && !(claimed && f.kind !== 'number')) defect(report, where, `${f.kind} "${f.fragment}" is drawn and is neither in claims nor in a data file`);
  }
}

function checkAssets(ctx, format, seen, where) {
  const assets = Array.isArray(format.assets) ? format.assets : [];
  const fonts = seen.runs.map((r) => String(r.family ?? '').split(',')[0].replace(/["']/g, '').trim()).filter(Boolean);
  const needed = [...new Set([...seen.images, ...fonts.filter((f) => !GENERIC_FONTS.has(f.toLowerCase()))])];
  for (const ref of needed) {
    const name = ref.startsWith('data:') ? 'data' : ref;
    const asset = assets.find((a) => a.ref === name);
    checkRights(ctx.report, `${where} uses ${ref.slice(0, 40)}`, {
      rights: ctx.rights, ref: asset?.rights, file: seen.images.includes(ref) && name !== 'data' ? ref : undefined,
      use: ctx.use, commercial: ctx.commercial, on: ctx.on,
    });
  }
}

function checkExport(ctx, dir, format, sourceHash, where) {
  const { report } = ctx;
  if (!format.export) return unmeasured(report, where, 'no export named');
  const at = inside(dir, format.export);
  if (at.error) return unmeasured(report, where, `export: ${at.error}`);
  const media = readMedia(at.file);
  if (media.error) return unmeasured(report, where, `export: ${media.error}`);
  if (media.width !== format.width || media.height !== format.height) {
    defect(report, where, `export is ${media.width}x${media.height}, the format is ${format.width}x${format.height}`);
  }
  if (format.channel) checkMedia(ctx, format.channel, media, format.export, where);
  if (!format.exportOf) return unmeasured(report, where, 'the export does not record its source: run --stamp right after exporting');
  if (format.exportOf !== sourceHash) defect(report, where, 'the export is older than its source: export again, then --stamp');
  return undefined;
}

function checkFormat(ctx, dir, format) {
  const { report } = ctx;
  const where = `format ${format.id}`;
  if (!(format.width > 0 && format.height > 0)) return unmeasured(report, where, 'width and height must be numbers');
  const at = inside(dir, format.source);
  if (at.error) return defect(report, where, `source: ${at.error}`);
  const source = fs.readFileSync(at.file);
  const svg = parseSvg(source.toString('utf8'));
  if (!svg) return unmeasured(report, where, `${format.source} is not a well formed SVG`);
  const box = String(svg.attrs.viewBox ?? '').trim().split(/[\s,]+/).map(Number);
  if (box.length !== 4 || box[2] !== format.width || box[3] !== format.height || box[0] || box[1]) {
    defect(report, where, `viewBox "${svg.attrs.viewBox ?? 'missing'}" does not match the format 0 0 ${format.width} ${format.height}`);
  }
  const seen = walk(svg, { scale: 1, size: undefined, fill: undefined, opacity: 1, hidden: false }, { runs: [], images: [], unread: new Set() });
  for (const why of seen.unread) unmeasured(report, where, why);
  if (seen.styled) unmeasured(report, where, 'a <style> block sets appearance this check does not read: use attributes or style=""');
  if (seen.used) unmeasured(report, where, '<use> draws content this check does not follow');
  const texts = Array.isArray(format.texts) ? format.texts : [];
  const phone = ctx.phoneWidth / format.width;
  for (const run of seen.runs) {
    checkTextRun(ctx, run, { where, format, phone, entry: texts.find((t) => t.id === run.owner.attrs.id) });
  }
  checkBoxes(ctx, format, texts, where);
  const lines = new Map();
  for (const r of seen.runs) lines.set(r.owner, `${lines.get(r.owner) ?? ''} ${r.text}`);
  checkFigures(ctx, [...lines.values()].join('\n'), where);
  checkAssets(ctx, format, seen, where);
  checkExport(ctx, dir, format, sha(source), where);
  return undefined;
}

/** Records, for each export present, the source it was made from. */
export function stamp(dir) {
  const file = path.join(dir, 'image-set.json');
  const read = readJson(file);
  if (read.error) return { error: read.error };
  const formats = (read.value.formats ?? []).map((f) => {
    const source = inside(dir, f.source);
    return source.error || inside(dir, f.export).error ? f : { ...f, exportOf: sha(fs.readFileSync(source.file)) };
  });
  fs.writeFileSync(file, `${JSON.stringify({ ...read.value, formats }, null, 2)}\n`);
  return { stamped: formats.filter((f) => f.exportOf).length };
}

export function checkImageSet(dir, args = {}) {
  const report = createReport();
  const base = context(report, args);
  const read = readJson(path.join(dir, 'image-set.json'));
  if (read.error) { unmeasured(report, 'image-set.json', read.error); return report; }
  const set = read.value;
  if (set.format !== 'image-set.1') unmeasured(report, 'image-set.json', 'format must be "image-set.1"');
  const formats = Array.isArray(set.formats) ? set.formats : [];
  if (!formats.length) unmeasured(report, 'image-set.json', 'no formats');
  const data = (Array.isArray(set.data) ? set.data : []).map((name) => {
    const at = inside(dir, name);
    if (at.error) { defect(report, 'data', at.error); return ''; }
    return fs.readFileSync(at.file, 'utf8');
  });
  checkClaimRows(report, set.claims, { dir, root: base.root, on: base.on });
  const ctx = {
    ...base,
    phoneWidth: base.config.phoneWidth ?? PHONE_WIDTH,
    minPx: base.config.minTextPx ?? MIN_TEXT_PX,
    claims: Array.isArray(set.claims) ? set.claims : [],
    dataText: data.join('\n'),
    rights: loadRights(report, { dir, root: base.root, named: set.register }),
    commercial: set.commercial,
    use: set.use ?? 'social',
  };
  note(report, `text is measured on a ${ctx.phoneWidth} px wide phone, smallest ${ctx.minPx} px (settings marketing.phoneWidth, marketing.minTextPx)`);
  for (const format of formats) checkFormat(ctx, dir, format);
  return report;
}

if (startedDirectly(import.meta.url)) {
  program(() => {
    const args = parseArgs(process.argv.slice(2), ['json', 'stamp'], ['root', 'on', 'channels']);
    const dir = args._[0];
    if (!dir) {
      process.stderr.write('usage: check-image-set.mjs <folder with image-set.json> [--root <project>] [--on YYYY-MM-DD] [--json] [--stamp]\n');
      return 2;
    }
    if (args.stamp) {
      const r = stamp(dir);
      process.stdout.write(r.error ? `image-set.json: ${visibleLine(r.error)}\n` : `recorded the source of ${r.stamped} export(s)\n`);
      return r.error ? 2 : 0;
    }
    return print(checkImageSet(dir, args), { title: `image set ${dir}`, notCovered: NOT_COVERED, json: args.json });
  });
}
