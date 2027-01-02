// Makes the brand kit from brand/source/. By hand, not in the site build: `node site/scripts/make-brand.mjs`.
//   --check       makes nothing; fails when a file is missing, old, changed by hand or of the wrong size
//   --committed   with --check: looks only at the files that are in git, for a fresh copy of the repository
//   --out <dir>   where the kit is (default brand/kit)
//   --publish <file>  makes only the zip, for the site; nothing while the press page is a draft
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import { FONT } from '../../brand/source/brand.mjs';
import { APPROVED, waiting, ZIP_MB } from '../../brand/source/press.mjs';
import { document } from './brand/art.mjs';
import { icns, ico, icoSizes, zip } from './brand/encode.mjs';
import { worstContrast } from './brand/measure.mjs';
import { pieces } from './brand/pieces.mjs';
import { readFacts } from './brand/sheet.mjs';
import { loadFont } from './brand/text.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..', '..');
const SOURCE = path.join(ROOT, 'brand', 'source');
const KIT = path.join(ROOT, 'brand', 'kit');
const MIN_CONTRAST = 4.5;
const EXTRA = [[FONT.file, 'fonts/Sora.ttf', 'Il carattere del kit'], [FONT.licence, 'fonts/Sora-OFL.txt', 'La licenza del carattere, da tenere accanto al file']];
/** What the app and the site are built from. The rest is made on demand: see brand/.gitignore. */
const COMMITTED = /^(app-icons|tray|web)\//;
/** The pictures of the site are copies of files of the kit. */
const SITE = [['web/favicon.svg', 'site/public/favicon.svg'], ['web/favicon.svg', 'site/src/assets/mark.svg'], ['web/icon-180.png', 'site/public/apple-touch-icon.png'], ['web/og-1200x630.png', 'site/public/og.png']];
/** Pictures the maintainer said yes to, by content: a picture drawn again and different is no longer approved. */
const yes = JSON.parse(fs.readFileSync(path.join(SOURCE, 'approved.json'), 'utf8'));
/** `later` names the pictures that changed after the first yes, under the day of their own. */
const dayOf = (file) => Object.keys(yes.later ?? {}).filter((day) => yes.later[day].includes(file)).sort().at(-1) ?? yes.date;
const approved = (f) => (f.group === 'Stampa' ? APPROVED : yes.files[f.path] === f.sha256 ? dayOf(f.path) : null);
const sha = (data) => crypto.createHash('sha256').update(data).digest('hex');
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)])).sort();
/** The figures of the agents are drawn by the app, and nothing of the kit is made from them. */
const FIGURES = path.join(SOURCE, 'figures') + path.sep;
const all = () => pieces(loadFont(path.join(SOURCE, FONT.file)), readFacts(ROOT));

/** One number for everything that decides how the kit looks. Line endings are ignored: a Windows checkout is not a change. */
function fingerprint() {
  const inputs = [...walk(SOURCE).filter((f) => !f.startsWith(FIGURES)), ...walk(path.join(HERE, 'brand')), path.join(HERE, 'make-brand.mjs')];
  const one = (f) => { const b = fs.readFileSync(f); return `${path.relative(ROOT, f).split(path.sep).join('/')} ${sha(f.endsWith('.ttf') ? b : b.toString('utf8').replaceAll('\r\n', '\n'))}`; };
  return sha(inputs.map(one).join('\n'));
}
/** Draws an SVG at the asked size, from its shapes and not from a smaller picture. */
export function draw(svg, w, h) { const own = Number(/width="([\d.]+)"/.exec(svg)[1]); return sharp(Buffer.from(svg), { density: (72 * w) / own }).resize(w, h, { fit: 'fill' }); }

async function encode(piece, done) {
  if (piece.kind === 'text') return Buffer.from(piece.text);
  if (piece.kind === 'icns') return icns(Object.fromEntries(piece.from.map((p) => [path.basename(p), done.get(p)])));
  if (piece.kind === 'ico') return ico(await Promise.all(piece.sizes.map(async (size) => ({ size, raw: await draw(piece.draw(size), size, size).ensureAlpha().raw().toBuffer(), png: await draw(piece.draw(size), size, size).png().toBuffer() }))));
  if (piece.path.endsWith('.svg')) return Buffer.from(`${piece.svg}\n`);
  return draw(piece.svg, piece.w, piece.h).png({ compressionLevel: 9 }).toBuffer();
}
/** A card is refused when a line leaves the margin or is hard to read on what is under it. */
async function judge({ path: name, card }) {
  if (!card || card.boxes.length === 0) return null;
  const my = card.marginY ?? card.margin; const inside = (b) => b.x >= card.margin - 1 && b.x + b.w <= card.w - card.margin + 1 && b.y >= my - 1 && b.y + b.h <= card.h - my + 14;
  const out = card.boxes.find((b) => !inside(b)); if (out) throw new Error(`${name}: "${out.text}" leaves the margin`);
  const { data, info } = await draw(document(card.w, card.h, card.under), card.w, card.h).flatten({ background: '#17181c' }).raw().toBuffer({ resolveWithObject: true });
  const worst = Math.min(...card.boxes.map((b) => worstContrast(data, info, b)));
  if (worst < MIN_CONTRAST) throw new Error(`${name}: a line reaches only ${worst.toFixed(2)}:1`);
  return Number(worst.toFixed(2));
}
async function draws() {
  const done = new Map(); const files = [];
  for (const p of all()) {
    const textContrast = await judge(p); const data = await encode(p, done); done.set(p.path, data);
    if (p.max && data.length > p.max) throw new Error(`${p.path}: ${data.length} bytes, the site accepts ${p.max}`);
    files.push({ path: p.path, group: p.group, purpose: p.purpose, ...(p.w ? { width: p.w, height: p.h } : {}), ...(p.sizes ? { sizes: p.sizes } : {}), bytes: data.length, sha256: sha(data), named: p.named === true, ...(p.back ? { back: p.back } : {}), ...(textContrast ? { textContrast } : {}) });
  }
  for (const [from, to, purpose] of EXTRA) { const data = fs.readFileSync(path.join(SOURCE, from)); done.set(to, data); files.push({ path: to, group: 'Carattere', purpose, bytes: data.length, sha256: sha(data), named: false }); }
  return { done, files: files.map((f) => ({ ...f, approved: approved(f) })), packed: zip([...done].map(([name, data]) => [`brand-kit/${name}`, data])) };
}
async function make(out) {
  const { done, files, packed } = await draws();
  fs.rmSync(out, { recursive: true, force: true });
  for (const [name, data] of done) { const to = path.join(out, name); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, data); }
  fs.writeFileSync(path.join(out, 'manifest.json'), `${JSON.stringify({ source: fingerprint(), files }, null, 1)}\n`);
  fs.writeFileSync(path.join(out, 'brand-kit.zip'), packed);
  if (out === KIT) for (const [from, to] of SITE) fs.writeFileSync(path.join(ROOT, to), done.get(from));
  console.log(`${files.length} files, ${(files.reduce((n, f) => n + f.bytes, 0) / 1e6).toFixed(1)} MB; zip ${(packed.length / 1e6).toFixed(1)} MB`);
}
/** The zip the press page links to. The page says its weight, so a zip of another weight is refused. */
async function publish(file) {
  if (waiting().length > 0) { console.log(`make-brand: the press page is a draft (waiting for ${waiting().join(', ')}): no zip made`); return; }
  const { packed } = await draws(); if (Math.abs(packed.length / 1e6 - ZIP_MB) > 0.6) throw new Error(`the zip weighs ${(packed.length / 1e6).toFixed(1)} MB, the page says ${ZIP_MB}: correct ZIP_MB`);
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, packed); console.log(`make-brand: ${file}, ${(packed.length / 1e6).toFixed(1)} MB`);
}
/** @returns {Promise<string[]>} what is wrong; empty when the kit is whole and current. */
export async function check(out, only = /./) {
  const list = path.join(out, 'manifest.json'); if (!fs.existsSync(list)) return [`no kit in ${out}`];
  const kit = JSON.parse(fs.readFileSync(list, 'utf8')); const expected = new Map(all().map((p) => [p.path, p])); const listed = new Set(kit.files.map((f) => f.path));
  const wrong = [...(kit.source === fingerprint() ? [] : ['old: the source changed after the kit was made']), ...[...expected.keys(), ...EXTRA.map(([, to]) => to)].filter((p) => only.test(p) && !listed.has(p)).map((p) => `${p}: not in the kit`)];
  for (const f of kit.files.filter(({ path: p }) => only.test(p))) {
    const file = path.join(out, f.path); if (!fs.existsSync(file)) { wrong.push(`${f.path}: missing`); continue; }
    const data = fs.readFileSync(file); const want = expected.get(f.path); if (sha(data) !== f.sha256) wrong.push(`${f.path}: changed after it was made`);
    if (want?.kind === 'text' && data.toString('utf8') !== want.text) wrong.push(`${f.path}: its text or its figures are old`);
    if (f.path.endsWith('.png')) { const m = await sharp(data).metadata().catch(() => ({})); if (m.width !== want?.w || m.height !== want?.h) wrong.push(`${f.path}: ${m.width}x${m.height}, expected ${want?.w}x${want?.h}`); }
    if (f.path.endsWith('.ico') && data.length > 6 && String(icoSizes(data)) !== String(want?.sizes)) wrong.push(`${f.path}: sizes ${icoSizes(data)}`);
  }
  if (out === KIT) for (const [from, to] of SITE) { const f = kit.files.find((x) => x.path === from); if (!fs.existsSync(path.join(ROOT, to)) || sha(fs.readFileSync(path.join(ROOT, to))) !== f?.sha256) wrong.push(`${to}: not the same as ${from} of the kit`); }
  return wrong;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { check: { type: 'boolean' }, committed: { type: 'boolean' }, out: { type: 'string' }, publish: { type: 'string' } } }); const out = path.resolve(values.out ?? KIT);
  if (values.publish) await publish(path.resolve(values.publish)); else if (values.check) { const wrong = await check(out, values.committed ? COMMITTED : undefined); wrong.forEach((w) => console.error(w)); console.log(wrong.length ? `${wrong.length} problems` : 'the kit is whole and current'); process.exitCode = wrong.length ? 1 : 0; } else await make(out);
}
