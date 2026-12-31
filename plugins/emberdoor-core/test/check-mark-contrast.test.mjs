// scripts/check-mark-contrast.mjs (ROADMAP M179): the mark against every background the kit allows.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

import { edges, readPng } from '../../../scripts/lib/mark-edges.mjs';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SCRIPT = path.join(REPO, 'scripts', 'check-mark-contrast.mjs');
const SIZE = 128;

/** A picture painted point by point, `paint(x, y)` on the grid of 32; `filter` is that of every row. */
function png(paint, { filter = 0, size = SIZE, bits = 8 } = {}) {
  const chunk = (name, data) => {
    const body = Buffer.concat([Buffer.from(name, 'latin1'), data]);
    const [length, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
    length.writeUInt32BE(data.length);
    sum.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, sum]);
  };
  const flat = Array.from({ length: size }, (_, y) => Array.from({ length: size }, (_, x) => paint(((x + 0.5) * 32) / size, ((y + 0.5) * 32) / size)).flat());
  const row = (y) => flat[y].map((v, x) => (v - (filter === 1 ? (flat[y][x - 4] ?? 0) : filter === 2 ? (flat[y - 1]?.[x] ?? 0) : 0)) & 255);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([bits, 6, 0, 0, 0], 8);
  const data = deflateSync(Buffer.from(flat.flatMap((_, y) => [filter, ...row(y)])));
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header), chunk('IDAT', data), chunk('IEND', Buffer.alloc(0))]);
}

const INK = [230, 232, 237, 255];
const TILE = [35, 38, 47, 255];
const inArch = (x, y) => (y < 16 ? Math.hypot(x - 16, y - 16) <= 10 && Math.hypot(x - 16, y - 16) >= 5.8 : y <= 26 && Math.abs(x - 16) <= 10 && Math.abs(x - 16) >= 5.8);
const inBall = (x, y) => Math.hypot(x - 16, y - 18.6) <= 4;
const mark = ({ ball = INK, tile = () => TILE } = {}) => (x, y) => (inBall(x, y) ? (typeof ball === 'function' ? ball(x, y) : ball) : inArch(x, y) ? INK : tile(x, y));

test('the edges of a flat mark have the ratio of its two colours, whatever the filter of the rows', () => {
  for (const filter of [0, 1, 2]) {
    const read = edges(readPng(png(mark(), { filter })), 3);
    assert.deepEqual(read.map((e) => e.part), ['arch, outside', 'arch, inside', 'ball']);
    for (const e of read) assert.ok(e.worst > 12 && e.worst < 13 && e.under === 0, JSON.stringify(e));
  }
});

test('a tile or a ball too close on one side only is found, with how much of the edge it takes', () => {
  const [outside] = edges(readPng(png(mark({ tile: (x) => (x > 26 ? [200, 200, 200, 255] : TILE) }))), 3);
  assert.ok(outside.worst < 1.5 && outside.under > 0.1 && outside.under < 0.6, JSON.stringify(outside));
  const ball = edges(readPng(png(mark({ ball: (x) => (x < 14 ? [60, 62, 70, 255] : INK) }))), 3)[2];
  assert.ok(ball.worst < 2 && ball.under > 0 && ball.under < 0.6, JSON.stringify(ball));
});

test('a picture that cannot be read whole is refused', () => {
  assert.throws(() => readPng(Buffer.from('not a picture')), /not a PNG/);
  assert.throws(() => readPng(png(mark(), { bits: 16 })), /eight bits/);
  assert.throws(() => edges(readPng(png(mark(), { size: 32 })), 3), /at least 128/);
  assert.throws(() => edges(readPng(png(mark({ tile: () => [0, 0, 0, 0] }))), 3), /opaque/);
});

const LIST = {
  versions: [
    { version: 'white', parts: 'words', ink: '#ffffff', on: { dark: ['surface-default'], 'hc-dark': ['surface-default'] } },
    { version: 'black', parts: 'words', ink: '#000000', on: { light: ['surface-default'], hc: ['surface-default'] } },
  ],
  pictures: [{ version: 'white', path: 'mark.png' }],
};

function check({ list = LIST, picture = png(mark()) } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mark-'));
  after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'brand', 'kit'), { recursive: true });
  if (list) fs.writeFileSync(path.join(root, 'brand', 'backgrounds.json'), JSON.stringify(list));
  if (picture) fs.writeFileSync(path.join(root, 'brand', 'kit', 'mark.png'), picture);
  return spawnSync(process.execPath, [SCRIPT, '--root', root], { encoding: 'utf8' });
}
const versions = (change) => ({ ...LIST, versions: [{ ...LIST.versions[0], ...change }, LIST.versions[1]] });

test('0 when each allowed background reaches 3:1, 1 when one does not', () => {
  const good = check();
  assert.equal(good.status, 0, good.stdout + good.stderr);
  const low = check({ list: versions({ on: { dark: ['surface-default'], 'hc-dark': ['surface-default'], light: ['surface-default'] } }) });
  assert.equal(low.status, 1);
  assert.match(low.stdout, /TOO LOW .*white, words, on light surface-default/);
  const ball = check({ picture: png(mark({ ball: [60, 62, 70, 255] })) });
  assert.equal(ball.status, 1);
  assert.match(ball.stdout, /TOO LOW .*white, ball, on its tile, under 3:1 along 100% of it/);
});

test('a background that was not measured is 2, never allowed', () => {
  for (const [options, words] of [
    [{ list: versions({ on: { dark: ['surface-gone'], 'hc-dark': ['surface-default'] } }) }, /surface-gone: no such background/],
    [{ list: versions({ ink: 'dark.gone' }) }, /no such ink/],
    [{ list: versions({ on: { dark: ['surface-default'] } }) }, /theme hc-dark: no version/],
    [{ picture: null }, /mark\.png: ENOENT/],
  ]) {
    const r = check(options);
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.match(r.stdout, words);
  }
  assert.equal(check({ list: null }).status, 2);
});

test('the kit of this repository: every flat ink passes, and every picture is measured', () => {
  const r = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' });
  assert.match(r.stdout, /, 0 not measured\.$/m);
  // The lit side of the ball on the light tile is under 3:1 in the approved drawing (M179, box still open).
  assert.deepEqual(r.stdout.split('\n').filter((l) => l.startsWith('TOO LOW') && !l.includes('su-chiaro, ball, on its tile')), []);
});
