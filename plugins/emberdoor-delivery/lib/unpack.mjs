/**
 * The bytes inside a compressed file, for a search. Node standard library only.
 *
 *   contentsOf(name, bytes) -> [Buffer] | null     every content that can be searched; null when it cannot be opened
 *
 * It knows gzip, brotli by the ending of the name, and zip with archives inside (a program of the Java world is a zip that
 * holds zips). Nothing is written, so a path inside an archive leads nowhere. Past the limits the answer is null, never a part.
 */
import zlib from 'node:zlib';

const MAX_BYTES = 512 * 1024 * 1024;
const MAX_ENTRIES = 50_000;
const MAX_LEVELS = 4;
const END = 0x06054b50;
const ENTRY = 0x02014b50;
const LOCAL = 0x04034b50;

const isZip = (b) => b.length > 22 && b.readUInt32LE(0) === LOCAL;
const isGzip = (b) => b.length > 2 && b[0] === 0x1f && b[1] === 0x8b;

function endOfZip(b) {
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65_557); i -= 1) if (b.readUInt32LE(i) === END) return i;
  return -1;
}

/** The entries of a zip as [{ name, bytes }]; throws when the file is not one that this reader knows. */
function entriesOf(b, left) {
  const end = endOfZip(b);
  if (end < 0) throw new Error('no directory');
  const count = b.readUInt16LE(end + 10);
  let at = b.readUInt32LE(end + 16);
  if (count === 0xffff || at === 0xffffffff || count > MAX_ENTRIES) throw new Error('too large');
  const found = [];
  for (let i = 0; i < count; i += 1) {
    if (b.readUInt32LE(at) !== ENTRY) throw new Error('not an entry');
    const [flags, method, size, full] = [b.readUInt16LE(at + 8), b.readUInt16LE(at + 10), b.readUInt32LE(at + 20), b.readUInt32LE(at + 24)];
    const [name, extra, comment, local] = [b.readUInt16LE(at + 28), b.readUInt16LE(at + 30), b.readUInt16LE(at + 32), b.readUInt32LE(at + 42)];
    left.bytes -= full;
    if (flags & 1 || ![0, 8].includes(method) || left.bytes < 0) throw new Error('encrypted, another method or too large');
    const from = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28);
    const raw = b.subarray(from, from + size);
    found.push({ name: b.toString('utf8', at + 46, at + 46 + name), bytes: method ? zlib.inflateRawSync(raw, { maxOutputLength: full + 1 }) : raw });
    at += 46 + name + extra + comment;
  }
  return found;
}

function open(name, bytes, level, left) {
  if (level > MAX_LEVELS) throw new Error('too deep');
  const inner = (b, n = name) => { left.bytes -= b.length; if (left.bytes < 0) throw new Error('too large'); return open(n, b, level + 1, left); };
  if (isZip(bytes)) return entriesOf(bytes, left).flatMap((e) => [Buffer.from(e.name), ...open(e.name, e.bytes, level + 1, left)]);
  if (isGzip(bytes)) return inner(zlib.gunzipSync(bytes, { maxOutputLength: MAX_BYTES }), name.replace(/\.gz$/i, ''));
  if (/\.br$/i.test(name)) return inner(zlib.brotliDecompressSync(bytes, { maxOutputLength: MAX_BYTES }), name.replace(/\.br$/i, ''));
  return [bytes];
}

export function contentsOf(name, bytes) {
  try { return open(name, bytes, 0, { bytes: MAX_BYTES }); } catch { return null; }
}
