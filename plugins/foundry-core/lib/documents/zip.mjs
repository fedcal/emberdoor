/**
 * A small ZIP reader for office files that may be hostile. Node standard library only, memory only:
 * it writes nothing, starts nothing and opens no connection.
 *
 *   openZip(buffer, limits)  { ok, value: { names, read(name, max) } } or a could-not-measure value.
 *
 * Every entry is decompressed once while opening, under a size limit that zlib enforces, so a broken
 * or growing entry is refused even when nothing later asks for it. Refused: ZIP64, several disks,
 * encryption, any method but stored (0) and deflate (8), names that climb or repeat, local headers
 * that disagree with the central directory, entries whose data overlaps, and a wrong CRC-32.
 * Every byte before the directory must belong to a listed entry, and nothing may follow the end
 * record, a deflate stream or a folder: content nobody lists is content nobody looked at.
 */
import zlib from 'node:zlib';
import { ok, cnm, guard } from '../parse/result.mjs';

export const LIMITS = Object.freeze({
  fileBytes: 128 * 1024 * 1024,
  entries: 5000,
  entryBytes: 64 * 1024 * 1024,
  totalBytes: 256 * 1024 * 1024,
  /** Above ratioFloor bytes, an entry may not be more than `ratio` times its compressed size. */
  ratio: 200,
  ratioFloor: 1024 * 1024,
});

const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;
const ZIP64_LOCATOR = 0x07064b50;
const DESCRIPTOR = 0x08074b50;

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Why an entry name is not acceptable, or null. */
export function nameProblem(name) {
  if (!name) return 'an entry has no name';
  if (/[\u0000-\u001f]/.test(name)) return 'an entry name holds control characters';
  if (name.includes('\\')) return 'an entry name holds a backslash';
  if (name.startsWith('/') || /^[A-Za-z]:/.test(name)) return 'an entry name is an absolute path';
  if (name.split('/').some((p) => p === '..' || p === '.')) return 'an entry name climbs out of the folder';
  return null;
}

function findEnd(buf) {
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i -= 1) {
    if (buf.readUInt32LE(i) === EOCD && i + 22 + buf.readUInt16LE(i + 20) === buf.length) return i;
  }
  return -1;
}

function readDirectory(buf, limits) {
  const end = buf.length >= 22 ? findEnd(buf) : -1;
  if (end === -1) return cnm('truncated-archive', 'the archive has no end record: it is truncated or not a ZIP');
  const disk = buf.readUInt16LE(end + 4);
  const onDisk = buf.readUInt16LE(end + 8);
  const count = buf.readUInt16LE(end + 10);
  const size = buf.readUInt32LE(end + 12);
  const offset = buf.readUInt32LE(end + 16);
  if (count === 0xffff || size === 0xffffffff || offset === 0xffffffff || (end >= 20 && buf.readUInt32LE(end - 20) === ZIP64_LOCATOR)) {
    return cnm('unsupported-zip64', 'ZIP64 archives are not read');
  }
  if (disk !== 0 || buf.readUInt16LE(end + 6) !== 0 || onDisk !== count) return cnm('unsupported-multi-disk', 'the archive spans several disks');
  if (count > limits.entries) return cnm('too-many-entries', `the archive holds more than ${limits.entries} entries`);
  if (buf.readUInt16LE(end + 20) !== 0) return cnm('unlisted-bytes', 'the archive carries a comment, which is not read');
  if (offset + size !== end) return cnm('broken-archive', 'the central directory is not where the end record says');
  const entries = [];
  const seen = new Set();
  let at = offset;
  for (let n = 0; n < count; n += 1) {
    if (at + 46 > end || buf.readUInt32LE(at) !== CENTRAL) return cnm('broken-archive', `central directory entry ${n + 1} is damaged`);
    const flags = buf.readUInt16LE(at + 8);
    const nameLength = buf.readUInt16LE(at + 28);
    const next = at + 46 + nameLength + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
    if (next > end) return cnm('broken-archive', `central directory entry ${n + 1} runs past the directory`);
    const nameBytes = buf.subarray(at + 46, at + 46 + nameLength);
    const entry = {
      name: nameBytes.toString('utf8'), nameBytes, flags,
      method: buf.readUInt16LE(at + 10), crc: buf.readUInt32LE(at + 16),
      packed: buf.readUInt32LE(at + 20), size: buf.readUInt32LE(at + 24), local: buf.readUInt32LE(at + 42),
    };
    const bad = nameProblem(entry.name);
    if (bad) return cnm('unsafe-name', bad);
    if (seen.has(entry.name.toLowerCase())) return cnm('duplicate-name', 'two entries have the same name');
    seen.add(entry.name.toLowerCase());
    if (flags & 0x2041) return cnm('encrypted', 'an entry is encrypted: the file is locked with a password');
    if (entry.method !== 0 && entry.method !== 8) return cnm('unknown-compression', `compression method ${entry.method} is not read`);
    if (entry.size > limits.entryBytes) return cnm('too-large', `a part is larger than ${limits.entryBytes} bytes`);
    if (entry.size > limits.ratioFloor && entry.size > entry.packed * limits.ratio) {
      return cnm('suspicious-ratio', `a part claims to grow more than ${limits.ratio} times when opened`);
    }
    entries.push(entry);
    at = next;
  }
  if (at !== end) return cnm('broken-archive', 'the central directory holds more than the declared entries');
  return ok({ entries, directoryStart: offset });
}

/** The compressed bytes of one entry, after the local header has been checked against the directory. */
function locate(buf, entry, directoryStart) {
  const at = entry.local;
  if (at + 30 > directoryStart || buf.readUInt32LE(at) !== LOCAL) return cnm('broken-archive', 'a local header is missing');
  const flags = buf.readUInt16LE(at + 6);
  const nameLength = buf.readUInt16LE(at + 26);
  const start = at + 30 + nameLength + buf.readUInt16LE(at + 28);
  const stop = start + entry.packed;
  if (stop > directoryStart) return cnm('truncated-archive', 'the data of an entry is cut short');
  if (flags & 0x2041) return cnm('encrypted', 'an entry is encrypted: the file is locked with a password');
  if ((flags & 8) !== (entry.flags & 8)) return cnm('header-mismatch', 'a local header disagrees with the central directory');
  const described = (flags & 8) === 0
    && (buf.readUInt32LE(at + 14) !== entry.crc || buf.readUInt32LE(at + 18) !== entry.packed || buf.readUInt32LE(at + 22) !== entry.size);
  if (buf.readUInt16LE(at + 8) !== entry.method || described || !buf.subarray(at + 30, at + 30 + nameLength).equals(entry.nameBytes)) {
    return cnm('header-mismatch', 'a local header disagrees with the central directory');
  }
  return ok({ start, stop, from: at });
}

/** The length of the data descriptor at `at`, with or without its signature, or 0 when it is wrong. */
function descriptorLength(buf, at, entry, limit) {
  const matches = (from) => from + 12 <= limit
    && buf.readUInt32LE(from) === entry.crc && buf.readUInt32LE(from + 4) === entry.packed && buf.readUInt32LE(from + 8) === entry.size;
  if (at + 4 <= limit && buf.readUInt32LE(at) === DESCRIPTOR && matches(at + 4)) return 16;
  return matches(at) ? 12 : 0;
}

/** Each entry starts where the one before it ends, and the last one ends at the directory. */
function coverage(buf, ordered, directoryStart) {
  let expected = 0;
  for (const { entry, span } of ordered) {
    if (span.from < expected) return cnm('overlapping-entries', 'two entries share the same bytes');
    if (span.from > expected) return cnm('unlisted-bytes', 'the archive holds bytes that no listed entry accounts for');
    expected = span.stop;
    if (entry.flags & 8) {
      const length = descriptorLength(buf, expected, entry, directoryStart);
      if (!length) return cnm('header-mismatch', 'a data descriptor disagrees with the central directory');
      expected += length;
    }
  }
  if (expected !== directoryStart) return cnm('unlisted-bytes', 'the archive holds bytes that no listed entry accounts for');
  return ok(null);
}

function inflate(buf, entry, span, max) {
  if (entry.size > max) return cnm('too-large', `a part is larger than ${max} bytes`);
  const packed = buf.subarray(span.start, span.stop);
  let bytes = packed;
  if (entry.method === 8) {
    try {
      // One byte past the declared size is enough to see that the entry lies about it.
      const opened = zlib.inflateRawSync(packed, { maxOutputLength: entry.size + 1, info: true });
      if (opened.engine.bytesWritten !== packed.length) return cnm('unlisted-bytes', 'bytes follow the end of the compressed data of a part');
      bytes = opened.buffer;
    } catch (error) {
      return error.code === 'ERR_BUFFER_TOO_LARGE'
        ? cnm('grows-past-limit', 'a part grows beyond its declared size or the limit when opened')
        : cnm('broken-entry', 'a part cannot be decompressed');
    }
  }
  if (bytes.length !== entry.size) return cnm('grows-past-limit', 'a part does not have its declared size when opened');
  if (crc32(bytes) !== entry.crc) return cnm('broken-entry', 'a part has the wrong CRC-32');
  return ok(bytes);
}

export function openZip(buf, overrides = {}) {
  const limits = { ...LIMITS, ...overrides };
  return guard(() => {
    if (!Buffer.isBuffer(buf)) return cnm('invalid-input', 'expected bytes');
    if (buf.length > limits.fileBytes) return cnm('too-large', `the file is larger than ${limits.fileBytes} bytes`);
    const directory = readDirectory(buf, limits);
    if (!directory.ok) return directory;
    const { entries, directoryStart } = directory.value;
    const spans = new Map();
    for (const entry of entries) {
      const span = locate(buf, entry, directoryStart);
      if (!span.ok) return span;
      spans.set(entry.name, { entry, span: span.value });
    }
    const ordered = [...spans.values()].sort((a, b) => a.span.from - b.span.from);
    const covered = coverage(buf, ordered, directoryStart);
    if (!covered.ok) return covered;
    let total = 0;
    for (const { entry, span } of ordered) {
      if (entry.name.endsWith('/') && entry.size > 0) return cnm('unlisted-bytes', 'a folder entry holds data');
      total += entry.size;
      if (total > limits.totalBytes) return cnm('too-large', `the parts together are larger than ${limits.totalBytes} bytes`);
      const opened = inflate(buf, entry, span, limits.entryBytes);
      if (!opened.ok) return opened;
    }
    return ok({
      names: entries.map((e) => e.name).filter((n) => !n.endsWith('/')),
      read(name, max = limits.entryBytes) {
        const found = spans.get(name);
        return found ? inflate(buf, found.entry, found.span, max) : cnm('missing-part', 'a part the file refers to is not there');
      },
    });
  });
}
