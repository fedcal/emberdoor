// Makes the brand kit from brand/source/. By hand, not in the site build: `node site/scripts/make-brand.mjs`.
//   --check       makes nothing; fails when a file is missing, old, changed by hand or of the wrong size
//   --out <dir>   where the kit is (default brand/kit)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import { FONT } from '../../brand/source/brand.mjs';
import { document } from './brand/art.mjs';
import { icns, ico, icoSizes, zip } from './brand/encode.mjs';
import { worstContrast } from './brand/measure.mjs';
import { pieces } from './brand/pieces.mjs';
import { loadFont } from './brand/text.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..', '..');
const SOURCE = path.join(ROOT, 'brand', 'source');
const MIN_CONTRAST = 4.5;
const EXTRA = [[FONT.file, 'fonts/Sora.ttf', 'Il carattere del kit'], [FONT.licence, 'fonts/Sora-OFL.txt', 'La licenza del carattere, da tenere accanto al file']];
const sha = (data) => crypto.createHash('sha256').update(data).digest('hex');
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)])).sort();
const font = () => loadFont(path.join(SOURCE, FONT.file));

/** One number for everything that decides how the kit looks. Line endings are ignored: a Windows checkout is not a change. */
function fingerprint() {
  const inputs = [...walk(SOURCE), ...walk(path.join(HERE, 'brand')), path.join(HERE, 'make-brand.mjs'), path.join(ROOT, 'desktop/src/ui/palette.mjs')];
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
async function make(out) {
  const done = new Map(); const files = [];
  for (const p of pieces(font())) {
    const textContrast = await judge(p); const data = await encode(p, done); done.set(p.path, data);
    if (p.max && data.length > p.max) throw new Error(`${p.path}: ${data.length} bytes, the site accepts ${p.max}`);
    files.push({ path: p.path, group: p.group, purpose: p.purpose, ...(p.w ? { width: p.w, height: p.h } : {}), ...(p.sizes ? { sizes: p.sizes } : {}), bytes: data.length, sha256: sha(data), named: p.named === true, ...(p.back ? { back: p.back } : {}), ...(textContrast ? { textContrast } : {}) });
  }
  for (const [from, to, purpose] of EXTRA) { const data = fs.readFileSync(path.join(SOURCE, from)); done.set(to, data); files.push({ path: to, group: 'Carattere', purpose, bytes: data.length, sha256: sha(data), named: false }); }
  fs.rmSync(out, { recursive: true, force: true });
  for (const [name, data] of done) { const to = path.join(out, name); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, data); }
  fs.writeFileSync(path.join(out, 'manifest.json'), `${JSON.stringify({ source: fingerprint(), files }, null, 1)}\n`);
  const packed = zip([...done].map(([name, data]) => [`brand-kit/${name}`, data])); fs.writeFileSync(path.join(out, 'brand-kit.zip'), packed);
  console.log(`${files.length} files, ${(files.reduce((n, f) => n + f.bytes, 0) / 1e6).toFixed(1)} MB; zip ${(packed.length / 1e6).toFixed(1)} MB`);
}
/** @returns {Promise<string[]>} what is wrong; empty when the kit is whole and current. */
export async function check(out) {
  const list = path.join(out, 'manifest.json'); if (!fs.existsSync(list)) return [`no kit in ${out}`];
  const kit = JSON.parse(fs.readFileSync(list, 'utf8')); const expected = new Map(pieces(font()).map((p) => [p.path, p])); const listed = new Set(kit.files.map((f) => f.path));
  const wrong = [...(kit.source === fingerprint() ? [] : ['old: the source changed after the kit was made']), ...[...expected.keys(), ...EXTRA.map(([, to]) => to)].filter((p) => !listed.has(p)).map((p) => `${p}: not in the kit`)];
  for (const f of kit.files) {
    const file = path.join(out, f.path); if (!fs.existsSync(file)) { wrong.push(`${f.path}: missing`); continue; }
    const data = fs.readFileSync(file); const want = expected.get(f.path); if (sha(data) !== f.sha256) wrong.push(`${f.path}: changed after it was made`);
    if (f.path.endsWith('.png')) { const m = await sharp(data).metadata().catch(() => ({})); if (m.width !== want?.w || m.height !== want?.h) wrong.push(`${f.path}: ${m.width}x${m.height}, expected ${want?.w}x${want?.h}`); }
    if (f.path.endsWith('.ico') && data.length > 6 && String(icoSizes(data)) !== String(want?.sizes)) wrong.push(`${f.path}: sizes ${icoSizes(data)}`);
  }
  return wrong;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { check: { type: 'boolean' }, out: { type: 'string' } } }); const out = path.resolve(values.out ?? path.join(ROOT, 'brand', 'kit'));
  if (values.check) { const wrong = await check(out); wrong.forEach((w) => console.error(w)); console.log(wrong.length ? `${wrong.length} problems` : 'the kit is whole and current'); process.exitCode = wrong.length ? 1 : 0; } else await make(out);
}
