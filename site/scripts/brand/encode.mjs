// Containers that sharp does not write: .ico, .icns and .zip. Standard library only.
import zlib from 'node:zlib';

/** 32-bit bitmap entry with its (empty) mask, as every version of Windows reads it. */
function bitmap(raw, n) {
  const head = Buffer.alloc(40); head.writeUInt32LE(40, 0); head.writeInt32LE(n, 4); head.writeInt32LE(n * 2, 8); head.writeUInt16LE(1, 12); head.writeUInt16LE(32, 14);
  const pixels = Buffer.alloc(n * n * 4);
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) {
      const from = ((n - 1 - y) * n + x) * 4; const to = (y * n + x) * 4;
      pixels[to] = raw[from + 2]; pixels[to + 1] = raw[from + 1]; pixels[to + 2] = raw[from]; pixels[to + 3] = raw[from + 3];
    }
  }
  return Buffer.concat([head, pixels, Buffer.alloc(Math.ceil(n / 32) * 4 * n)]);
}
const total = (list) => list.reduce((n, b) => n + b.length, 0);

/** @param images [{ size, raw, png }]: raw RGBA is used below 256 px, PNG at 256. */
export function ico(images) {
  const data = images.map(({ size, raw, png }) => (size >= 256 ? png : bitmap(raw, size)));
  const head = Buffer.alloc(6); head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4); const start = 6 + 16 * images.length;
  const entries = images.map(({ size }, i) => { const e = Buffer.alloc(16); e[0] = size % 256; e[1] = size % 256; e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6); e.writeUInt32LE(data[i].length, 8); e.writeUInt32LE(start + total(data.slice(0, i)), 12); return e; });
  return Buffer.concat([head, ...entries, ...data]);
}
export const icoSizes = (b) => Array.from({ length: b.readUInt16LE(4) }, (_, i) => b[6 + i * 16] || 256);

const ICNS = Object.freeze({ 'icon_16x16.png': 'icp4', 'icon_16x16@2x.png': 'ic11', 'icon_32x32.png': 'icp5', 'icon_32x32@2x.png': 'ic12', 'icon_128x128.png': 'ic07', 'icon_128x128@2x.png': 'ic13', 'icon_256x256.png': 'ic08', 'icon_256x256@2x.png': 'ic14', 'icon_512x512.png': 'ic09', 'icon_512x512@2x.png': 'ic10' });
/** @param files the ten PNG files of an iconset, by name. */
export function icns(files) {
  const parts = Object.entries(ICNS).map(([name, type]) => { const h = Buffer.alloc(8); h.write(type, 0, 'latin1'); h.writeUInt32BE(files[name].length + 8, 4); return Buffer.concat([h, files[name]]); });
  const head = Buffer.alloc(8); head.write('icns', 0, 'latin1'); head.writeUInt32BE(8 + total(parts), 4);
  return Buffer.concat([head, ...parts]);
}

/** A plain zip. Dates are fixed, so the same files give the same bytes. */
export function zip(files) {
  const local = []; const central = []; let offset = 0;
  for (const [name, data] of files) {
    const n = Buffer.from(name); const packed = zlib.deflateRawSync(data, { level: 9 }); const common = Buffer.alloc(26);
    common.writeUInt16LE(20, 0); common.writeUInt16LE(0x0800, 2); common.writeUInt16LE(8, 4); common.writeUInt16LE(0x0021, 8);
    common.writeUInt32LE(zlib.crc32(data), 10); common.writeUInt32LE(packed.length, 14); common.writeUInt32LE(data.length, 18); common.writeUInt16LE(n.length, 22);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); common.copy(c, 6); c.writeUInt32LE(offset, 42);
    local.push(Buffer.from([0x50, 0x4b, 3, 4]), common, n, packed); central.push(c, n); offset += 30 + n.length + packed.length;
  }
  const dir = Buffer.concat(central); const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, dir, end]);
}
