/**
 * Is this an image, by its whole structure? The parts it declares must follow each other from the first
 * byte to the last, and there must be a picture among them. A name proves nothing, and neither does a
 * beginning: a text or a packed file can follow three right bytes. What is in the picture is not looked at.
 *
 * TIFF is left out on purpose: it declares no end, so nothing shows what else the file holds.
 * Node standard library only. Reading past the end throws, and that means no.
 */

const at = (b, offset, words) => b.toString('latin1', offset, offset + words.length) === words;

/** Parts of `head` bytes before each one's data, up to the end of the file: true when they fill it exactly. */
function parts(b, start, next) {
  let i = start;
  while (i < b.length) {
    const to = next(i);
    if (!(to > i) || to > b.length) return false;
    i = to;
  }
  return i === b.length;
}

function isPng(b) {
  if (!at(b, 0, '\x89PNG\r\n\x1a\n') || !at(b, 8, '\0\0\0\x0dIHDR') || !b.readUInt32BE(16) || !b.readUInt32BE(20)) return false;
  let picture = false;
  let end = -1;
  const whole = parts(b, 8, (i) => {
    if (end !== -1) return -1; // nothing may follow the end
    if (at(b, i + 4, 'IDAT')) picture = true;
    const to = i + 12 + b.readUInt32BE(i);
    if (at(b, i + 4, 'IEND')) end = to;
    return to;
  });
  return whole && picture && end === b.length;
}

function isJpeg(b) {
  if (!at(b, 0, '\xff\xd8')) return false;
  let size = false;
  let i = 2;
  for (;;) {
    if (b.readUInt8(i) !== 0xff) return false;
    const marker = b.readUInt8(i + 1);
    if (marker === 0xff) { i += 1; continue; } // filling
    if (marker < 0xc0 || (marker >= 0xd0 && marker <= 0xd8)) return false;
    const to = i + 2 + b.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) size = b.readUInt16BE(i + 5) > 0 && b.readUInt16BE(i + 7) > 0;
    i = to;
    if (marker !== 0xda) continue;
    for (;;) { // the picture itself, up to the next marker
      i = b.indexOf(0xff, i);
      if (i === -1) return false;
      const next = b.readUInt8(i + 1);
      if (next === 0xd9) return size && i + 2 === b.length;
      if (next !== 0 && next !== 0xff && !(next >= 0xd0 && next <= 0xd7)) break;
      i += next === 0xff ? 1 : 2;
    }
  }
}

function isGif(b) {
  if (!(at(b, 0, 'GIF87a') || at(b, 0, 'GIF89a')) || !b.readUInt16LE(6) || !b.readUInt16LE(8)) return false;
  const colours = (flags) => (flags & 0x80 ? 3 * 2 ** ((flags & 7) + 1) : 0);
  const blocks = (start) => { let i = start; while (b.readUInt8(i)) i += 1 + b.readUInt8(i); return i + 1; };
  let picture = false;
  let i = 13 + colours(b.readUInt8(10));
  for (;;) {
    const kind = b.readUInt8(i);
    if (kind === 0x3b) return picture && i + 1 === b.length;
    if (kind === 0x21) i = blocks(i + 2);
    else if (kind === 0x2c) { picture = true; i = blocks(i + 11 + colours(b.readUInt8(i + 9))); } else return false;
  }
}

function isWebp(b) {
  if (!at(b, 0, 'RIFF') || !at(b, 8, 'WEBP') || b.readUInt32LE(4) + 8 !== b.length) return false;
  let picture = false;
  return parts(b, 12, (i) => {
    const size = b.readUInt32LE(i + 4);
    if (size > 0 && ['VP8 ', 'VP8L', 'ANMF'].some((k) => at(b, i, k))) picture = true;
    return i + 8 + size + (size % 2);
  }) && picture;
}

/** Only without compression, where the size of the picture follows from its fields. */
function isBmp(b) {
  if (!at(b, 0, 'BM') || b.readUInt32LE(2) !== b.length || b.readUInt32LE(14) < 40) return false;
  const [from, width, height, bits, packed] = [b.readUInt32LE(10), b.readInt32LE(18), Math.abs(b.readInt32LE(22)), b.readUInt16LE(28), b.readUInt32LE(30)];
  return width > 0 && height > 0 && bits > 0 && (packed === 0 || packed === 3) && from + Math.ceil((width * bits) / 32) * 4 * height === b.length;
}

/** The pictures of an icon must fill the file, one after the other, after the list that names them. */
function isIcon(b) {
  if (!(at(b, 0, '\0\0\x01\0') || at(b, 0, '\0\0\x02\0'))) return false;
  const count = b.readUInt16LE(4);
  const list = Array.from({ length: Math.min(count, b.length / 16) }, (_, n) => ({ size: b.readUInt32LE(6 + 16 * n + 8), from: b.readUInt32LE(6 + 16 * n + 12) }))
    .sort((x, y) => x.from - y.from);
  const end = list.reduce((to, p) => (p.from === to && p.size > 0 && (at(b, p.from, '\x89PNG') || b.readUInt32LE(p.from) === 40) ? to + p.size : NaN), 6 + 16 * count);
  return count > 0 && end === b.length;
}

function isIcns(b) {
  return at(b, 0, 'icns') && b.readUInt32BE(4) === b.length && b.length > 8
    && parts(b, 8, (i) => (b.readUInt32BE(i + 4) > 8 ? i + b.readUInt32BE(i + 4) : -1));
}

/** AVIF and HEIC. Any other kind of part than these four makes it something this cannot tell. */
function isHeif(b) {
  if (!at(b, 4, 'ftyp') || !/^(?:avi[fs]|hei[cx]|mif1)$/.test(b.toString('latin1', 8, 12))) return false;
  const seen = new Set();
  return parts(b, 0, (i) => {
    const kind = b.toString('latin1', i + 4, i + 8);
    seen.add(kind);
    return ['ftyp', 'meta', 'moov', 'mdat'].includes(kind) && b.readUInt32BE(i) >= 8 ? i + b.readUInt32BE(i) : -1;
  }) && seen.has('mdat') && (seen.has('meta') || seen.has('moov'));
}

const KINDS = [isPng, isJpeg, isGif, isWebp, isBmp, isIcon, isIcns, isHeif];

/** With a packed file or a PDF inside it is more than an image. */
export function isImage(bytes) {
  const fits = KINDS.some((is) => { try { return is(bytes); } catch { return false; } });
  return fits && !bytes.includes('PK\x03\x04', 0, 'latin1') && !bytes.includes('%PDF-', 0, 'latin1');
}

/** Does the name say image too? */
export const namedAsImage = (name) => /\.(?:png|jpe?g|gif|webp|bmp|ico|cur|icns|avif|hei[cf])$/i.test(name);
