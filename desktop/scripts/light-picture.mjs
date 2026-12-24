/**
 * The lights of the field as small PNG pictures, computed from the tokens, for a native build: there React
 * Native has no gradient that is not experimental, and its own Image stretches a picture smoothly. The desktop
 * window does not need them: a style sheet draws the same light. Run: node scripts/light-picture.mjs <directory>
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { FIELD } from '../src/ui/aspect.mjs';

/** Enough for any window: a light has no edge to keep sharp. */
export const SIZE = 128;
const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const RGBA_8_BITS = [8, 6, 0, 0, 0];

function chunk(name, data) {
  const body = Buffer.concat([Buffer.from(name, 'latin1'), data]);
  const length = Buffer.alloc(4);
  const sum = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  sum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, sum]);
}

function parts(colour) {
  const [, list] = /^rgba\((.+)\)$/.exec(colour) ?? [];
  const numbers = list?.split(',').map(Number) ?? [];
  if (numbers.length !== 4 || numbers.some(Number.isNaN)) throw new Error(`"${colour}" is not written as rgba(red, green, blue, opacity)`);
  return numbers;
}

/** A round light: the full opacity of the colour at the centre, nothing at the edge, in a straight line between. */
export function lightPicture(colour, size = SIZE) {
  const [red, green, blue, opacity] = parts(colour);
  const middle = size / 2;
  const row = (y) => [0, ...Array.from({ length: size }, (_, x) => {
    const away = Math.hypot(x + 0.5 - middle, y + 0.5 - middle) / middle;
    return [red, green, blue, Math.round(255 * opacity * Math.max(0, 1 - away))];
  }).flat()];
  const header = Buffer.alloc(8);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  const pixels = Buffer.from(Array.from({ length: size }, (_, y) => row(y)).flat());
  return Buffer.concat([SIGNATURE, chunk('IHDR', Buffer.concat([header, Buffer.from(RGBA_8_BITS)])), chunk('IDAT', deflateSync(pixels, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/** One picture for each light that a theme really has: high contrast has none. */
export const pictures = () => Object.entries(FIELD).flatMap(([theme, { ambient, calling }]) => Object.entries({ ambient, calling })
  .filter(([, colour]) => colour !== 'transparent')
  .map(([light, colour]) => ({ name: `light-${theme}-${light}.png`, bytes: lightPicture(colour) })));

async function main(directory) {
  if (!directory) throw new Error('say where to write the pictures: node scripts/light-picture.mjs <directory>');
  await mkdir(directory, { recursive: true });
  for (const { name, bytes } of pictures()) {
    await writeFile(path.join(directory, name), bytes);
    console.log(`${name}: ${bytes.length} bytes`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv[2]).catch((error) => { console.error(error.message); process.exitCode = 1; });
}
