/**
 * Pictures, sound, video, fonts and archives (ROADMAP M137): files whose contents this inventory does
 * not look at, whatever their size. The name and the first bytes have to agree, because a name alone
 * can hide a text and first bytes alone say nothing about what the project calls the file.
 */
import fs from 'node:fs';

const HEAD_BYTES = 512;
const riff = (kind) => new RegExp(`^RIFF[^]{4}${kind}`);
const FTYP = /^\0[^]{3}ftyp/;
const EBML = /^\x1a\x45\xdf\xa3/;
const OGG = /^OggS\0/;
const ZIP = /^PK(?:\x03\x04|\x05\x06|\x07\x08)/;
const GZIP = /^\x1f\x8b\x08/;
const BZIP = /^BZh[1-9](?:1AY&SY|\x17\x72\x45\x38\x50\x90)/;
const XZ = /^\xfd7zXZ\0/;
const ZSTD = /^\x28\xb5\x2f\xfd/;

/** Extension to the first bytes such a file has, one letter for each byte. */
const FIRST_BYTES = new Map(Object.entries({
  png: /^\x89PNG\r\n\x1a\n/, jpg: /^\xff\xd8\xff/, jpeg: /^\xff\xd8\xff/, gif: /^GIF8[79]a/, webp: riff('WEBP'), bmp: /^BM[^]{4}\0{4}/,
  ico: /^\0\0\x01\0/, icns: /^icns\0/, tif: /^(?:II\*\0|MM\0\*)/, tiff: /^(?:II\*\0|MM\0\*)/, avif: FTYP, heic: FTYP, psd: /^8BPS\0/,
  mp3: /^(?:ID3[\x02-\x04]|\xff[\xe2-\xfb])/, wav: riff('WAVE'), ogg: OGG, oga: OGG, opus: OGG, flac: /^fLaC[\0\x80]/, m4a: FTYP, aac: /^\xff[\xf0\xf1\xf8\xf9]/, aiff: /^FORM[^]{4}AIF[FC]/, mid: /^MThd\0/,
  mp4: FTYP, m4v: FTYP, mov: FTYP, webm: EBML, mkv: EBML, avi: riff('AVI '), ogv: OGG, mpg: /^\0\0\x01[\xb3\xba]/, mpeg: /^\0\0\x01[\xb3\xba]/,
  woff: /^wOFF/, woff2: /^wOF2/, ttf: /^(?:\0\x01\0\0|true\0)/, otf: /^OTTO\0/, ttc: /^ttcf\0/, eot: /^[^]{34}LP/,
  zip: ZIP, jar: ZIP, war: ZIP, ear: ZIP, whl: ZIP, gz: GZIP, tgz: GZIP, bz2: BZIP, tbz2: BZIP, xz: XZ, txz: XZ, zst: ZSTD, '7z': /^7z\xbc\xaf\x27\x1c/, rar: /^Rar!\x1a\x07/, tar: /^[^]{257}ustar/,
}));

/** The start of a file, or null. A link is not followed, and a pipe put in its place does not hold the program. */
function headOf(file) {
  let fd = null;
  try {
    fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0));
    const buffer = Buffer.alloc(HEAD_BYTES);
    return buffer.subarray(0, fs.readSync(fd, buffer, 0, HEAD_BYTES, 0)).toString('latin1');
  } catch {
    return null; // the caller then opens it as any other file, and says why it could not
  } finally {
    if (fd !== null) fs.closeSync(fd);
  }
}

/** Whether the file at `file`, which the project calls `rel`, is one of these. */
export function isMedia(file, rel) {
  const first = FIRST_BYTES.get(/\.([A-Za-z0-9]+)$/.exec(rel)?.[1].toLowerCase());
  return first !== undefined && first.test(headOf(file) ?? '');
}
