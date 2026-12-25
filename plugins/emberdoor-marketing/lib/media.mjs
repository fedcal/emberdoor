// Sizes read from the headers of a file, without a dependency. Nothing is decoded.
// PNG, JPEG, GIF, WebP, and the index of an MP4 or MOV file.
// Returns { type, width, height, bytes[, seconds, audio] } or { type?, error }.
import fs from 'node:fs';

const readAt = (fd, offset, length) => {
  const b = Buffer.alloc(length);
  const n = fs.readSync(fd, b, 0, length, offset);
  return b.subarray(0, n);
};

function png(fd) {
  const h = readAt(fd, 0, 24);
  if (h.length < 24 || h.toString('latin1', 12, 16) !== 'IHDR') return { error: 'the PNG header is damaged' };
  return { width: h.readUInt32BE(16), height: h.readUInt32BE(20) };
}

function gif(fd) {
  const h = readAt(fd, 0, 10);
  return h.length < 10 ? { error: 'the GIF header is damaged' } : { width: h.readUInt16LE(6), height: h.readUInt16LE(8) };
}

function jpeg(fd, size) {
  for (let off = 2; off + 4 <= size;) {
    const h = readAt(fd, off, 9);
    if (h[0] !== 0xff) break;
    const marker = h[1];
    if (marker === 0xff) { off += 1; continue; }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) { off += 2; continue; }
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return h.length < 9 ? { error: 'the JPEG header is damaged' } : { width: h.readUInt16BE(7), height: h.readUInt16BE(5) };
    }
    const length = h.readUInt16BE(2);
    if (length < 2) break;
    off += 2 + length;
  }
  return { error: 'the JPEG header is damaged: no frame size found' };
}

function webp(fd) {
  const h = readAt(fd, 0, 30);
  if (h.length < 30) return { error: 'the WebP header is damaged' };
  const kind = h.toString('latin1', 12, 16);
  if (kind === 'VP8X') return { width: 1 + h.readUIntLE(24, 3), height: 1 + h.readUIntLE(27, 3) };
  if (kind === 'VP8 ') return { width: h.readUInt16LE(26) & 0x3fff, height: h.readUInt16LE(28) & 0x3fff };
  if (kind === 'VP8L') {
    const bits = h.readUInt32LE(21);
    return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >>> 14) & 0x3fff) };
  }
  return { error: 'the WebP header is damaged' };
}

/** The boxes between start and end: [{ type, body, end }]. */
function boxes(fd, start, end) {
  const out = [];
  for (let off = start; off + 8 <= end && out.length < 2000;) {
    const h = readAt(fd, off, 16);
    let size = h.readUInt32BE(0);
    let head = 8;
    if (size === 1 && h.length >= 16) { size = Number(h.readBigUInt64BE(8)); head = 16; }
    else if (size === 0) size = end - off;
    if (size < head || off + size > end) return null;
    out.push({ type: h.toString('latin1', 4, 8), body: off + head, end: off + size });
    off += size;
  }
  return out;
}

const child = (fd, box, type) => (box ? (boxes(fd, box.body, box.end) ?? []).find((b) => b.type === type) : undefined);

function mp4(fd, size) {
  const top = boxes(fd, 0, size);
  if (!top) return { error: 'the file is cut short or its boxes are damaged' };
  const moov = top.find((b) => b.type === 'moov');
  const mvhd = child(fd, moov, 'mvhd');
  if (!mvhd) return { error: 'no index (moov/mvhd) found' };
  const m = readAt(fd, mvhd.body, 32);
  const long = m[0] === 1;
  const scale = m.readUInt32BE(long ? 20 : 12);
  const duration = long ? Number(m.readBigUInt64BE(24)) : m.readUInt32BE(16);
  if (!scale || !duration) return { error: 'the index states no duration' };
  const out = { seconds: duration / scale, audio: false };
  for (const trak of (boxes(fd, moov.body, moov.end) ?? []).filter((b) => b.type === 'trak')) {
    const hdlr = child(fd, child(fd, trak, 'mdia'), 'hdlr');
    const kind = hdlr ? readAt(fd, hdlr.body, 12).toString('latin1', 8, 12) : '';
    if (kind === 'soun') out.audio = true;
    if (kind !== 'vide') continue;
    const tkhd = child(fd, trak, 'tkhd');
    if (!tkhd) continue;
    const t = readAt(fd, tkhd.body, tkhd.end - tkhd.body);
    const at = t[0] === 1 ? 88 : 76;
    const matrix = at - 36;
    // A quarter turn swaps what is stored for what is shown.
    const turned = t.readInt32BE(matrix) === 0 && t.readInt32BE(matrix + 4) !== 0;
    const w = Math.round(t.readUInt32BE(at) / 65536);
    const h = Math.round(t.readUInt32BE(at + 4) / 65536);
    Object.assign(out, turned ? { width: h, height: w } : { width: w, height: h });
  }
  return out.width ? out : { error: 'no video track found' };
}

export function sniff(head) {
  if (head.length >= 8 && head.readUInt32BE(0) === 0x89504e47) return 'png';
  if (head[0] === 0xff && head[1] === 0xd8) return 'jpeg';
  if (head.toString('latin1', 0, 4) === 'GIF8') return 'gif';
  if (head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  if (head.toString('latin1', 4, 8) === 'ftyp') return head.toString('latin1', 8, 12) === 'qt  ' ? 'mov' : 'mp4';
  return null;
}

const EXTENSIONS = { png: ['png'], jpeg: ['jpg', 'jpeg'], gif: ['gif'], webp: ['webp'], mp4: ['mp4', 'm4v'], mov: ['mov'] };

export const extensionFits = (type, file) => EXTENSIONS[type]?.includes(file.split('.').pop().toLowerCase()) ?? false;

export const isVideo = (type) => type === 'mp4' || type === 'mov';

export function readMedia(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const { size } = fs.fstatSync(fd);
    const type = sniff(readAt(fd, 0, 16));
    if (!type) return { error: 'not a PNG, JPEG, GIF, WebP, MP4 or MOV file', bytes: size };
    const read = isVideo(type) ? mp4(fd, size) : { png, gif, jpeg, webp }[type](fd, size);
    return { type, bytes: size, ...read };
  } catch (e) {
    return { error: `cannot be read (${e.message})` };
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}
