/**
 * Where a path lands (lib/real-place.mjs): through links, for names that are not there yet, and the same whether it
 * is asked alone or after others of the same folders.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { startBudget, stopBudget } from '../lib/judge-budget.mjs';
import { newPlaces, realPlace, realRoot } from '../lib/real-place.mjs';

const ROOT = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'real-place-')));
after(() => fs.rmSync(ROOT, { recursive: true, force: true }));
const at = (...names) => path.join(ROOT, ...names);
fs.mkdirSync(at('a', 'b'), { recursive: true });
fs.writeFileSync(at('a', 'file'), '');
let links = true;
try {
  fs.symlinkSync(at('a'), at('folder'), 'dir');
  fs.symlinkSync(at('a', 'later.json'), at('to-later'));
  fs.symlinkSync(at('to-later'), at('twice'));
  fs.symlinkSync(at('gone', 'x'), at('to-gone'));
  fs.symlinkSync(at('loop-b'), at('loop-a'));
  fs.symlinkSync(at('loop-a'), at('loop-b'));
} catch { links = false; } // Windows without the right to make links

describe('where a path lands', () => {
  test('a name that is not there keeps its place below the nearest folder', () => {
    assert.equal(realPlace(at('a', 'file')), at('a', 'file'));
    assert.equal(realPlace(at('a', 'x', 'y', 'z')), at('a', 'x', 'y', 'z'));
    assert.equal(realRoot(at('a')), at('a'));
    assert.equal(realRoot(at('x')), null);
  });
  test('links are followed, also to what is not there yet', { skip: !links }, () => {
    assert.equal(realPlace(at('folder', 'new')), at('a', 'new'));
    assert.equal(realPlace(at('to-later')), at('a', 'later.json'));
    assert.equal(realPlace(at('twice')), at('a', 'later.json'));
    assert.equal(realPlace(at('to-gone', 'y')), at('gone', 'x', 'y'));
    assert.ok(realPlace(at('loop-a', 'y')).endsWith('y'));
  });
  test('and are the same after other paths, in either order', () => {
    const names = ['', 'a', 'a/file', 'a/file/below', 'a/b/c/d', 'a/b/c', 'a/b/c/d/e', 'x', 'x/y', 'x/y/z', 'folder', 'folder/new/deep', 'folder/new', 'to-later', 'to-later/z', 'twice', 'twice/z', 'to-gone', 'to-gone/y', 'gone/x', 'loop-a', 'loop-a/y', 'loop-b/y'];
    for (const list of [names, [...names].reverse()]) {
      const seen = newPlaces();
      for (const name of [...list, ...list]) assert.equal(realPlace(at(name), seen), realPlace(at(name)), name);
    }
  });
  test('each folder is asked of the disk once', () => {
    const cost = (count, seen) => { startBudget(() => {}); for (let i = 0; i < count; i += 1) realPlace(at('m', ...Array(50).fill('d'), `f${i}`), seen ?? newPlaces()); return stopBudget(); };
    assert.ok(cost(20, newPlaces()) < cost(20) / 5);
  });
});
