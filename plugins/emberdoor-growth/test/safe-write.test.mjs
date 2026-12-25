// This plugin's copy of safe-write.mjs: what it reads, what it writes and what it refuses in a project that is input.
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';

import { REFUSED, checkWritable, isPlain, readInside, readPlain, realInside, refusedWrites, safeAppend, safeMkdir, safeWrite } from '../hooks/safe-write.mjs';

const temps = [];
after(() => { for (const d of temps) fs.rmSync(d, { recursive: true, force: true }); });
const temp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sw-')); temps.push(d); return d; };
const read = (f) => fs.readFileSync(f, 'utf8');
// A junction needs no privilege on Windows; elsewhere the type is ignored.
const linkDir = (target, at) => fs.symlinkSync(target, at, 'junction');

test('only a plain file of a sane size is read', () => {
  const root = temp();
  const file = path.join(root, 'a.json');
  fs.writeFileSync(file, '{}');
  assert.equal(isPlain(file), true);
  assert.equal(readPlain(file), '{}');
  assert.equal(isPlain(root), false);
  assert.throws(() => readPlain(root), { code: 'EMBERDOOR_NOT_PLAIN' });
  assert.throws(() => readPlain(path.join(root, 'absent')), { code: 'ENOENT' });
  const big = path.join(root, 'big');
  fs.writeFileSync(big, '');
  fs.truncateSync(big, 5_000_001);
  assert.equal(isPlain(big), false);
  assert.throws(() => readPlain(big), /is not a plain file, or is over 5000000 bytes/);
});

test('a link that leads outside the project brings no text in', () => {
  const root = temp();
  const outside = temp();
  fs.writeFileSync(path.join(outside, 'secret'), 'no');
  fs.writeFileSync(path.join(root, 'own'), 'yes');
  linkDir(outside, path.join(root, 'out'));
  assert.equal(readInside(root, path.join(root, 'own')), 'yes');
  assert.equal(readInside(root, path.join(root, 'out', 'secret')), null);
  assert.equal(realInside(root, path.join(root, 'out', 'secret')), null);
  assert.equal(realInside(root, path.join(root, 'absent')), null);
  assert.equal(realInside(root, path.join(root, 'own')), fs.realpathSync.native(path.join(root, 'own')));
});

test('a write creates its folders, replaces a whole file and leaves no temporary file', () => {
  const root = temp();
  const file = path.join(root, '.emberdoor', 'memory', 'INDEX.md');
  checkWritable(root, file);
  assert.equal(fs.existsSync(path.join(root, '.emberdoor')), false, 'a check creates nothing');
  safeWrite(root, file, 'one');
  safeWrite(root, file, 'two');
  assert.equal(read(file), 'two');
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ['INDEX.md']);
  assert.throws(() => safeWrite(root, file, 'x', { exclusive: true }), { code: 'EEXIST' });
  safeWrite(root, path.join(root, 'new'), 'n', { exclusive: true });
  assert.equal(read(path.join(root, 'new')), 'n');
});

test('a text that does not verify leaves the old file whole', () => {
  const root = temp();
  const file = path.join(root, 'config.json');
  safeWrite(root, file, 'old');
  const seen = [];
  assert.throws(() => safeWrite(root, file, 'bad', { verify: (text) => { seen.push(text); throw new Error('not valid'); } }), /not valid/);
  assert.deepEqual([seen, read(file), fs.readdirSync(root)], [['bad'], 'old', ['config.json']]);
});

test('a write through a link or out of the project is refused, one message per link', () => {
  const root = temp();
  const outside = temp();
  linkDir(outside, path.join(root, '.emberdoor'));
  const a = path.join(root, '.emberdoor', 'a');
  assert.throws(() => safeWrite(root, a, 'x'), (e) => e.code === REFUSED && /^\.emberdoor is a link that leads outside the project/.test(e.message));
  assert.throws(() => safeMkdir(root, path.join(root, '.emberdoor', 'deep')), { code: REFUSED });
  assert.deepEqual(fs.readdirSync(outside), []);
  const found = refusedWrites(root, [a, path.join(root, '.emberdoor', 'b'), path.join(root, 'fine')]);
  assert.equal(found.length, 1);
  assert.match(found[0], /does not write through it/);
  assert.throws(() => checkWritable(root, path.join(outside, 'x')), /is outside the project/);
});

test('safeMkdir creates the folders, and refuses a file standing in their place', () => {
  const root = temp();
  safeMkdir(root, path.join(root, 'a', 'b'));
  assert.equal(fs.statSync(path.join(root, 'a', 'b')).isDirectory(), true);
  fs.writeFileSync(path.join(root, 'f'), '');
  assert.throws(() => safeMkdir(root, path.join(root, 'f', 'b')), /f is not a folder/);
  assert.throws(() => safeWrite(root, path.join(root, 'a'), 'x'), /a is not a regular file/);
});

test('an append adds to the file, and above the limit moves it aside first', () => {
  const root = temp();
  const log = path.join(root, '.emberdoor', 'log');
  safeAppend(root, log, 'a\n');
  safeAppend(root, log, 'b\n');
  assert.equal(read(log), 'a\nb\n');
  safeAppend(root, log, 'c\n', { maxBytes: 4, rolled: 'log.1' });
  assert.deepEqual([read(log), read(path.join(path.dirname(log), 'log.1'))], ['c\n', 'a\nb\n']);
});
