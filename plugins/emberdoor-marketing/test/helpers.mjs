// Fixtures built in a temporary folder: tiny media headers, a package, and a runner.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PLUGIN = fileURLToPath(new URL('..', import.meta.url));
export const ON = '2026-12-31';

export const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'mkt-'));

export function put(dir, name, data) {
  const file = path.join(dir, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data));
  return file;
}

export function run(script, args) {
  const r = spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', script), ...args], { encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

export function png(width, height) {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'latin1');
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b;
}

const box = (type, ...parts) => {
  const body = Buffer.concat(parts);
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length + 8, 0);
  head.write(type, 4, 'latin1');
  return Buffer.concat([head, body]);
};

/** A file with an index and no picture: enough for duration, size and tracks. */
export function mp4({ seconds = 10, width = 1080, height = 1350, audio = false, pad = 100_000 } = {}) {
  const mvhd = Buffer.alloc(100);
  mvhd.writeUInt32BE(1000, 12);
  mvhd.writeUInt32BE(Math.round(seconds * 1000), 16);
  const track = (kind, w, h) => {
    const tkhd = Buffer.alloc(84);
    tkhd.writeUInt32BE(0x00010000, 40);
    tkhd.writeUInt32BE(0x00010000, 56);
    tkhd.writeUInt32BE(w * 65536, 76);
    tkhd.writeUInt32BE(h * 65536, 80);
    const hdlr = Buffer.alloc(24);
    hdlr.write(kind, 8, 'latin1');
    return box('trak', box('tkhd', tkhd), box('mdia', box('hdlr', hdlr)));
  };
  const tracks = [track('vide', width, height), ...(audio ? [track('soun', 0, 0)] : [])];
  return Buffer.concat([box('ftyp', Buffer.from('isom\0\0\0\0', 'latin1')), box('moov', box('mvhd', mvhd), ...tracks),
    box('mdat', Buffer.alloc(pad))]);
}

/**
 * Made-up limits "for posting by hand" on reserved addresses, so that each kind of fault can be shown
 * against a limit that binds. They are fixtures and say nothing about any real channel.
 */
export const limitRows = (channel, limits) => ({
  rows: Object.entries(limits).map(([limitName, value]) => ({
    channel, limit: limitName, value, unit: limitName === 'text.max' ? 'characters' : 'fixture', route: 'by hand', url: 'https://example.com/limits', readOn: ON,
  })),
});

export const row = (id, file, extra = {}) => ({
  id, file, origin: 'made-here', holder: 'Example', channels: ['social', 'video'], inUse: true, ...extra,
});

/**
 * A package that is clean once approved. `change` edits the post object before it is written;
 * returns the folder.
 */
export function postPackage({ text = 'We wrote a check. Try it.', change = (p) => p, rows, files = {}, approve = true } = {}) {
  const dir = tmp();
  const pack = change({
    format: 'post.1',
    commercial: true,
    paid: 'no',
    posts: [{ channel: 'linkedin', textFile: 'text/linkedin.txt', media: ['pic'] }],
    media: [{ id: 'pic', file: 'media/pic.png', alt: 'A terminal refusing a command', rights: 'r1', madeWith: 'human' }],
    claims: [],
  });
  put(dir, 'text/linkedin.txt', text);
  put(dir, 'media/pic.png', png(1200, 627));
  for (const [name, data] of Object.entries(files)) put(dir, name, data);
  put(dir, 'asset-rights.json', { register: 'asset-rights', rows: rows ?? [row('r1', 'media/pic.png')] });
  put(dir, 'post.json', pack);
  if (approve) {
    const first = run('check-post.mjs', [dir, '--root', dir, '--on', ON, '--fingerprint']);
    const fingerprint = /fingerprint ([0-9a-f]{64})/.exec(first.out)?.[1];
    put(dir, 'post.json', { ...pack, approval: { by: 'A Person', on: ON, fingerprint } });
  }
  return dir;
}

export const checkPost = (dir, on = ON, extra = []) => run('check-post.mjs', [dir, '--root', dir, '--on', on, ...extra]);
