/** An image is an image by its whole structure: how it begins, the sizes it declares, and where it ends. */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateSync, gzipSync } from 'node:zlib';

import { OLD, folder, search, searchIn, start } from './search.mjs';

const more = ['--allow', 'images'];
const b = (text) => Buffer.from(text, 'latin1');
const be32 = (n) => { const x = Buffer.alloc(4); x.writeUInt32BE(n); return x; };
const le32 = (n) => { const x = Buffer.alloc(4); x.writeUInt32LE(n); return x; };
const join = (...parts) => Buffer.concat(parts.map((p) => (typeof p === 'string' ? b(p) : p)));
const utf16 = Buffer.from(OLD, 'utf16le');

const chunk = (type, data = b('')) => join(be32(data.length), type, data, '\0\0\0\0');
const SIGNATURE = '\x89PNG\r\n\x1a\n';
const IHDR = chunk('IHDR', b('\0\0\0\x01\0\0\0\x01\x08\0\0\0\0'));
const IDAT = chunk('IDAT', deflateSync(Buffer.alloc(2)));
const png = (...extra) => join(SIGNATURE, IHDR, ...extra, IDAT, chunk('IEND'));

const segment = (marker, data) => join(`\xff${marker}`, Buffer.from([0, data.length + 2]), data);
const SOF = segment('\xc0', '\x08\0\x01\0\x01\x01\x01\x11\0');
const SOS = segment('\xda', '\x01\x01\0\0\x3f\0');
const jpeg = (...extra) => join('\xff\xd8', segment('\xe0', 'JFIF\0\x01\x01\0\0\x01\0\x01\0\0'), ...extra, SOF, SOS, 'ab\xff\0cd\xff\xd0ef', '\xff\xd9');

const gif = (size = '\x01\0\x01\0') => join('GIF89a', size, '\x80\0\0', '\0\0\0\xff\xff\xff', '!\xf9\x04\0\0\0\0\0', ',\0\0\0\0\x01\0\x01\0\0', '\x02\x02D\x01\0', ';');
const webp = (data = 'VP8L\x04\0\0\0\x2f\0\0\0') => join('RIFF', le32(data.length + 4), 'WEBP', data);
const bmp = join('BM', le32(58), '\0\0\0\0', le32(54), le32(40), le32(1), le32(1), '\x01\0\x18\0', Buffer.alloc(24), '\0\0\xff\0');
const ico = join('\0\0\x01\0\x01\0', '\x01\x01\0\0\x01\0\x20\0', le32(png().length), le32(22), png());
const icns = (data = join('ic07', be32(8 + png().length), png())) => join('icns', be32(8 + data.length), data);
const box = (type, data = '') => join(be32(8 + data.length), type, data);
const avif = join(box('ftyp', 'avif\0\0\0\0avifmif1'), box('meta', '\0\0\0\0abcd'), box('mdat', '\x01\x02'));

const IMAGES = { 'a.png': png(), 'b.jpg': jpeg(), 'c.gif': gif(), 'd.webp': webp(), 'e.bmp': bmp, 'f.ico': ico, 'g.icns': icns(), 'h.avif': avif };

test('images are 2, and --allow images makes that 0 and still counts them', () => {
  const root = folder({ ...IMAGES, 'ok.md': 'ok' });
  const plain = searchIn(root);
  assert.deepEqual([plain.exit, plain.unmeasured.length, plain.allowed], [2, 8, []]);
  for (const u of plain.unmeasured) assert.match(u, /is an image.*--allow images/);
  const r = searchIn(root, { more });
  assert.deepEqual([r.exit, r.read, r.unmeasured, r.allowed], [0, 1, [], Object.keys(IMAGES)]);
  assert.match(start(root, { more }).stdout.trim().split('\n').at(-1), /allowed, not read: 8 images \(a\.png, /);
});

const NOT_IMAGES = {
  'three bytes of a JPEG': b('\xff\xd8\xff'),
  'a JPEG start, then UTF-16 text': join('\xff\xd8\xff', utf16),
  'a JPEG start and end around UTF-16 text': join('\xff\xd8\xff\xe0', utf16, '\xff\xd9'),
  'a JPEG start, then packed data': join('\xff\xd8\xff', gzipSync(OLD)),
  'a JPEG start, then an old Word file': join('\xff\xd8\xff', '\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1', utf16),
  'a JPEG with text after its end': join(jpeg(), utf16),
  'a JPEG cut short': jpeg().subarray(0, -2),
  'a TIFF, which has no end to check': join('II*\0', utf16),
  'a GIF start, then UTF-16 text': join('GIF89a\0', utf16),
  'a GIF with no size': gif('\0\0\0\0'),
  'a GIF with text after its end': join(gif(), utf16),
  'a PNG header alone': join(SIGNATURE, IHDR),
  'a PNG header, then UTF-16 text': join(SIGNATURE, IHDR, utf16),
  'a PNG with text after its end': join(png(), utf16),
  'a PNG with no picture data': join(SIGNATURE, IHDR, chunk('IEND')),
  'a WebP that declares another size': join('RIFF', le32(400), 'WEBPVP8L\x04\0\0\0\x2f\0\0\0'),
  'a WebP with no picture': webp('EXIF\x04\0\0\0abcd'),
  'a BMP with text after its end': join(bmp, utf16),
  'an icon whose picture lies outside the file': ico.subarray(0, -4),
  'an icon with text after its end': join(ico, utf16),
  'an ICNS with a wrong inner size': icns(join('ic07', be32(999), 'x\0')),
  'an AVIF with text after its end': join(avif, utf16),
  'a zip': b('PK\x03\x04\x14\0\0\0'),
  'a PNG with a packed file inside': png(chunk('teXt', b('PK\x03\x04'))),
  'a PNG with a PDF inside': png(chunk('teXt', b('%PDF-1.7'))),
};
for (const [what, bytes] of Object.entries(NOT_IMAGES)) {
  test(`--allow images does not excuse ${what}`, () => {
    const r = search({ 'ok.md': 'ok', 'policy.png': bytes }, { more });
    assert.deepEqual([r.exit, r.allowed], [2, []]);
  });
}

test('every single byte cut from the end, or added to it, makes it no image', async () => {
  const { isImage } = await import('../lib/images.mjs');
  for (const [name, bytes] of Object.entries(IMAGES)) {
    assert.ok(isImage(bytes), name);
    assert.ok(!isImage(join(bytes, 'x')), `${name}, one more`);
    for (let n = 0; n < bytes.length; n += 1) assert.ok(!isImage(bytes.subarray(0, n)), `${name}, the first ${n}`);
  }
});

test('an image under another name is always named, however many there are', () => {
  const many = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [`a${n}.png`, png()]));
  const root = folder({ ...many, 'policy.doc': png(), 'ok.md': 'ok' });
  const r = start(root, { more });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /^allowed, not read, an image under another name: policy\.doc$/m);
});

test('--allow images never excuses a finding, and an unknown class is 2', () => {
  assert.equal(search({ 'a.md': OLD, 'a.png': png() }, { more }).exit, 1);
  assert.equal(search({ 'ok.md': 'ok', 'a.png': png(chunk('tEXt', b(`Comment\0${OLD}`))) }, { more }).exit, 1, 'a citation inside the image');
  assert.equal(search({ 'a.gif': `GIF89a ${OLD}` }, { more }).exit, 1, 'plain text is read, whatever it begins with');
  assert.equal(search({ 'a.png': png() }, { more }).exit, 2, 'no file was read at all');
  for (const wrong of ['pictures', 'images,pdf', '']) assert.equal(search({ 'ok.md': 'ok' }, { more: ['--allow', wrong] }).exit, 2, wrong);
});
