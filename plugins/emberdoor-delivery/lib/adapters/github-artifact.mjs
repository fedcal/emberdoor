/**
 * The files that a job kept, out of the archive that GitHub gives for an artifact. Pure. Node standard library only.
 *
 *   textsIn(bytes, digest) -> Map(name -> text) | null
 *
 * The archive is hostile: a job that runs the code of a change wrote it. So it is held against the digest that the platform lists for it,
 * it is read in memory and put nowhere, and each size has a limit. Null: it is another archive, or not one that this can read whole.
 */
import { createHash } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';

const MOST = Object.freeze({ files: 60, bytes: 2 * 1024 * 1024 });
const NAME = /^emberdoor-[a-z0-9-]{1,100}\.json$/;
const [END, ENTRY, LOCAL] = [0x06054b50, 0x02014b50, 0x04034b50];

/** Where the list of files begins: the last record of the archive says so, and a comment of any length may follow it. */
function listOf(b) {
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 65_535); i -= 1) {
    if (b.readUInt32LE(i) === END && i + 22 + b.readUInt16LE(i + 20) === b.length) return { count: b.readUInt16LE(i + 10), at: b.readUInt32LE(i + 16) };
  }
  return null;
}

function textAt(b, { method, packed, size, at }) {
  if (size > MOST.bytes || b.readUInt32LE(at) !== LOCAL) return null;
  const from = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28);
  const raw = b.subarray(from, from + packed);
  const data = method === 0 ? raw : method === 8 ? inflateRawSync(raw, { maxOutputLength: MOST.bytes }) : null;
  return raw.length === packed && data?.length === size ? data.toString('utf8') : null;
}

function read(b) {
  const list = listOf(b);
  if (!list || list.count > MOST.files) return null;
  const files = new Map();
  let i = list.at;
  for (let n = 0; n < list.count; n += 1) {
    if (b.readUInt32LE(i) !== ENTRY) return null;
    const [name, more, comment] = [b.readUInt16LE(i + 28), b.readUInt16LE(i + 30), b.readUInt16LE(i + 32)];
    const called = b.toString('utf8', i + 46, i + 46 + name);
    const text = NAME.test(called) && !files.has(called) ? textAt(b, { method: b.readUInt16LE(i + 10), packed: b.readUInt32LE(i + 20), size: b.readUInt32LE(i + 24), at: b.readUInt32LE(i + 42) }) : null;
    if (text === null) return null;
    files.set(called, text);
    i += 46 + name + more + comment;
  }
  return files;
}

export function textsIn(bytes, digest) {
  if (!Buffer.isBuffer(bytes) || `sha256:${createHash('sha256').update(bytes).digest('hex')}` !== digest) return null;
  // An archive that is cut or false ends in an error of the reader: then nobody knows what is in it.
  try { return read(bytes); } catch { return null; }
}
