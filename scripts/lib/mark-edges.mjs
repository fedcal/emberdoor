/**
 * The contrast of the mark against what is beside it, read from a finished picture. Node standard library only.
 *
 * The mark and its tile are painted with gradients, so no pair of flat colours answers for it. `edges` walks the outline
 * of the arch, outside and inside, and that of the ball, and compares the picture a little inside each point with the
 * picture a little outside it. The outline is that of `brand/source/marks.mjs`, on a grid of 32.
 */
import zlib from 'node:zlib';
import { contrastRatio } from '../../plugins/emberdoor-dev/skills/design-tokens/scripts/check-token-contrast.mjs';

const GRID = 32;
/** How far from the outline, in units of the grid: far enough from the mixed pixels of the edge, still beside it. */
const AWAY = [0.5, 1];
const SIGNATURE = '89504e470d0a1a0a';

const nearest = (left, up, corner) => {
  const guess = left + up - corner;
  const [a, b, c] = [left, up, corner].map((v) => Math.abs(guess - v));
  return a <= b && a <= c ? left : b <= c ? up : corner;
};
const UNDO = [() => 0, (l) => l, (l, u) => u, (l, u) => (l + u) >> 1, nearest];

/** The pixels of a PNG with eight bits a channel, red, green, blue and opacity, not interlaced. Throws on any other. */
export function readPng(bytes) {
  if (bytes.subarray(0, 8).toString('hex') !== SIGNATURE) throw new Error('not a PNG');
  let header = null;
  const data = [];
  for (let at = 8; at + 8 <= bytes.length;) {
    const length = bytes.readUInt32BE(at);
    const name = bytes.toString('latin1', at + 4, at + 8);
    const body = bytes.subarray(at + 8, at + 8 + length);
    if (name === 'IHDR') header = body;
    if (name === 'IDAT') data.push(body);
    at += 12 + length;
  }
  if (!header || header[8] !== 8 || header[9] !== 6 || header[12] !== 0) throw new Error('not a PNG of eight bits with red, green, blue and opacity');
  const [width, height] = [header.readUInt32BE(0), header.readUInt32BE(4)];
  const raw = zlib.inflateSync(Buffer.concat(data));
  const row = width * 4;
  if (raw.length !== (row + 1) * height) throw new Error('the picture is cut short');
  const pixels = Buffer.alloc(row * height);
  for (let y = 0; y < height; y += 1) {
    const undo = UNDO[raw[y * (row + 1)]];
    if (!undo) throw new Error('unknown filter');
    for (let x = 0; x < row; x += 1) {
      const left = x >= 4 ? pixels[y * row + x - 4] : 0;
      const up = y > 0 ? pixels[(y - 1) * row + x] : 0;
      const corner = x >= 4 && y > 0 ? pixels[(y - 1) * row + x - 4] : 0;
      pixels[y * row + x] = raw[y * (row + 1) + 1 + x] + undo(left, up, corner);
    }
  }
  return { width, height, pixels };
}

/** Points of the outline, each with the direction that leaves the shape. */
function outline() {
  const circle = (part, cx, cy, r, from, to, out) => Array.from({ length: Math.floor((to - from) / 3) + 1 }, (_, i) => {
    const angle = ((from + i * 3) * Math.PI) / 180;
    return { part, x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle), dx: out * Math.cos(angle), dy: out * Math.sin(angle) };
  });
  const leg = (part, x, dx) => Array.from({ length: 36 }, (_, i) => ({ part, x, y: 16 + i * 0.25, dx, dy: 0 }));
  return [
    ...circle('arch, outside', 16, 16, 10, 183, 357, 1), ...leg('arch, outside', 6, -1), ...leg('arch, outside', 26, 1),
    ...circle('arch, inside', 16, 16, 5.8, 183, 357, -1), ...leg('arch, inside', 10.2, 1), ...leg('arch, inside', 21.8, -1),
    ...circle('ball', 16, 18.6, 4, 0, 357, 1),
  ];
}

/** `[{ part, worst, under }]`: the lowest ratio along each edge, and the share of the edge under `min`. */
export function edges({ width, height, pixels }, min) {
  if (width !== height || width < GRID * 4) throw new Error(`a square picture of at least ${GRID * 4} px is needed`);
  const unit = width / GRID;
  const at = (x, y) => {
    const i = (Math.floor(y * unit) * width + Math.floor(x * unit)) * 4;
    if (pixels[i + 3] !== 255) throw new Error('the picture is not opaque beside the mark');
    return [pixels[i], pixels[i + 1], pixels[i + 2]];
  };
  const read = outline().map((p) => ({ part: p.part, ratio: Math.min(...AWAY.map((d) => contrastRatio(at(p.x - p.dx * d, p.y - p.dy * d), at(p.x + p.dx * d, p.y + p.dy * d)))) }));
  return [...new Set(read.map((p) => p.part))].map((part) => {
    const own = read.filter((p) => p.part === part).map((p) => p.ratio);
    return { part, worst: Math.min(...own), under: own.filter((r) => r < min).length / own.length };
  });
}
