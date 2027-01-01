// The kit comes from the chosen drawing, in every variant and size (ROADMAP M179). It reads the list of
// the kit and the files git holds; it draws nothing, so it needs no image library. What a picture looks
// like is not judged here.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { LINUX_SIZES, MACOS_POINTS, WINDOWS_LOGOS, WINDOWS_SCALES, WINDOWS_TARGETS } from '../../../brand/source/sizes.mjs';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const KIT = path.join(ROOT, 'brand', 'kit');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(KIT, 'manifest.json'), 'utf8'));
/** The drawing chosen by the maintainer on 2026-12-24 (D153), line endings aside. Another drawing is another choice. */
const DRAWING = { file: 'brand/source/marks.mjs', sha256: '2f1e0e6351ec215a12c691d78f1e36f9bd69f13044372f69344330c3c940f563' };
/** What git holds. The rest of the kit is made on demand by `site/scripts/make-brand.mjs`. */
const COMMITTED = /^(app-icons|tray|web)\//;

const sha = (data) => createHash('sha256').update(data).digest('hex');
const lf = (file) => fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n');

/** [path, width, height] of every variant and every size the three systems ask for. */
export function required() {
  const out = [];
  for (const layout of ['orizzontale', 'verticale', 'simbolo']) {
    for (const colour of ['su-chiaro', 'su-scuro', 'nero', 'bianco']) out.push([`logo/${layout}-${colour}.svg`], [`logo/${layout}-${colour}.png`]);
  }
  for (const point of MACOS_POINTS) {
    for (const scale of [1, 2]) out.push([`app-icons/macos/app.iconset/icon_${point}x${point}${scale === 2 ? '@2x' : ''}.png`, point * scale, point * scale]);
  }
  out.push(['app-icons/macos/app.icns'], ['app-icons/windows/app.ico']);
  for (const [name, w, h] of WINDOWS_LOGOS) {
    for (const s of WINDOWS_SCALES) out.push([`app-icons/windows/msix/${name}.scale-${s}.png`, Math.round((w * s) / 100), Math.round((h * s) / 100)]);
  }
  for (const size of WINDOWS_TARGETS) out.push([`app-icons/windows/msix/Square44x44Logo.targetsize-${size}.png`, size, size]);
  for (const size of LINUX_SIZES) out.push([`app-icons/linux/hicolor/${size}x${size}/apps/dev.federicocalo.emberdoor.png`, size, size]);
  return out;
}

/** What is missing or wrong, one line each; `dir` holds the committed files. */
export function gaps(manifest, dir) {
  const listed = new Map(manifest.files.map((f) => [f.path, f]));
  const out = [];
  for (const [name, width, height] of required()) {
    const row = listed.get(name);
    if (!row) { out.push(`${name}: not in the kit`); continue; }
    if (width && (row.width !== width || row.height !== height)) out.push(`${name}: listed as ${row.width}x${row.height}, not ${width}x${height}`);
    if (!COMMITTED.test(name)) continue;
    const file = path.join(dir, name);
    if (!fs.existsSync(file)) { out.push(`${name}: missing`); continue; }
    const data = fs.readFileSync(file);
    if (name.endsWith('.png') && width && (data.readUInt32BE(16) !== width || data.readUInt32BE(20) !== height)) out.push(`${name}: the picture is not ${width}x${height}`);
    // Text files are compared by their lines: a Windows checkout is not a change.
    if (sha(name.endsWith('.svg') ? data.toString('utf8').replaceAll('\r\n', '\n') : data) !== row.sha256) out.push(`${name}: not the file that was made`);
  }
  return out;
}

/** The same figure `make-brand.mjs` writes: everything that decides how the kit looks. */
function fingerprint() {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])).sort();
  const scripts = path.join(ROOT, 'site', 'scripts');
  // The figures of the people are drawn for the app and the video: no piece of the kit is made from them.
  const figures = path.join(ROOT, 'brand', 'source', 'figures') + path.sep;
  const inputs = [...walk(path.join(ROOT, 'brand', 'source')).filter((f) => !f.startsWith(figures)), ...walk(path.join(scripts, 'brand')), path.join(scripts, 'make-brand.mjs')];
  return sha(inputs.map((f) => `${path.relative(ROOT, f).split(path.sep).join('/')} ${sha(f.endsWith('.ttf') ? fs.readFileSync(f) : lf(f))}`).join('\n'));
}

const made = [];
after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

describe('the brand kit of the chosen drawing', () => {
  test('the drawing keeps its hash, and the kit was made from the sources as they are', () => {
    assert.equal(sha(lf(path.join(ROOT, DRAWING.file))), DRAWING.sha256, 'the chosen drawing changed');
    assert.equal(MANIFEST.source, fingerprint(), 'the kit is old: node site/scripts/make-brand.mjs');
  });
  test('light, dark, one colour and every size of the three systems are there', () => {
    assert.deepEqual(gaps(MANIFEST, KIT), []);
  });
  test('a size that is missing is named', () => {
    const name = 'app-icons/linux/hicolor/64x64/apps/dev.federicocalo.emberdoor.png';
    assert.deepEqual(gaps({ files: MANIFEST.files.filter((f) => f.path !== name) }, KIT), [`${name}: not in the kit`]);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'brand-kit-'));
    made.push(dir);
    fs.cpSync(KIT, dir, { recursive: true });
    fs.rmSync(path.join(dir, name));
    assert.deepEqual(gaps(MANIFEST, dir), [`${name}: missing`]);
  });
});
