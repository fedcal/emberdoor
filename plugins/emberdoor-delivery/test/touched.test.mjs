// M153 · why a release cannot be said to hold a change: which file, which lines, and which later commits wrote there.
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { createLook } from '../lib/contains.mjs';
import { createTouched } from '../lib/touched.mjs';
import { createGit } from '../lib/git.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { cleanTemps, tempDir } from './fixtures/project.mjs';
import { git, platform } from './fixtures/platform.mjs';
import { sha } from './fixtures/history.mjs';
import { sourceClone, withLines } from './fixtures/newer-release.mjs';

let p;
let s;
let why;
const asking = (root) => { const g = createGit({ kernel, root }); return createTouched(g, createLook(g)); };
before(async () => { p = await platform(); s = sourceClone(p.remote); why = asking(s.dir); });
after(async () => { await p.close(); cleanTemps(); });

const text = (changed) => ({ 'a.txt': withLines(changed) });
const MINE = { 5: 'the change', 25: 'the change too' };
let n = 0;
/** A change that writes `mine` over `first`, on a line of history of its own. */
const change = (first, mine) => {
  n += 1;
  s.on(`story-${n}`, 'origin/main');
  s.write(first);
  return s.write(mine);
};
const short = (answer) => answer.places.map(({ file, lines, is, commits }) => [file, lines && `${lines.from}-${lines.to}`, is, commits.length]);

describe('one place, with one cause', () => {
  test('a later commit wrote on a line: the file, the line as the release has it, and that commit alone', () => {
    const merged = change(text({}), text(MINE));
    const aside = s.write(text({ ...MINE, 15: 'other work' }));
    const later = s.write(text({ ...MINE, 1: 'one\nmore', 5: 'the change, repaired', 15: 'other work' }));
    const last = s.write(text({ ...MINE, 1: 'one\nmore', 5: 'the change, repaired', 15: 'other work, again' }));
    assert.deepEqual(why(last, merged), { cause: 'lines', places: [{ file: 'a.txt', lines: { from: 6, to: 6 }, is: 'rewritten', commits: [later] }], commits: [later] });
    assert.equal(why(aside, merged), null, 'nothing to explain while it holds');
  });

  test('two later commits on two lines, the oldest first', () => {
    const merged = change(text({}), text(MINE));
    const one = s.write(text({ ...MINE, 25: 'by one' }));
    const two = s.write(text({ 5: 'by two', 25: 'by one' }));
    const answer = why(two, merged);
    assert.deepEqual(short(answer), [['a.txt', '5-5', 'rewritten', 1], ['a.txt', '25-25', 'rewritten', 1]]);
    assert.deepEqual([answer.commits, answer.places.map((x) => x.commits[0])], [[one, two], [two, one]]);
  });

  test('two commits on the same line are both named, also when the second one moved it', () => {
    const merged = change(text({}), text(MINE));
    const one = s.write(text({ ...MINE, 5: 'by one' }));
    const two = s.write(text({ ...MINE, 2: 'x\ny\nz', 5: 'by two' }));
    assert.deepEqual([short(why(two, merged)), why(two, merged).commits], [[['a.txt', '7-7', 'rewritten', 2]], [one, two]]);
  });

  test('one of the places is again what it was before', () => {
    const merged = change(text({}), text(MINE));
    const later = s.write(text({ 5: MINE[5] }));
    assert.deepEqual([short(why(later, merged)), why(later, merged).commits], [[['a.txt', '25-25', 'back', 1]], [later]]);
  });

  test('a later commit took lines out', () => {
    const merged = change(text({}), text({ 9: 'line 9\nadded\nadded too' }));
    const later = s.write(text({ 9: 'line 9\nadded' }));
    const answer = why(later, merged);
    assert.deepEqual([answer.places.length, answer.places[0].is, answer.commits], [1, 'rewritten', [later]]);
    assert.ok([10, 11].includes(answer.places[0].lines.from), JSON.stringify(answer));
  });

  test('a new file of the change: only the lines that were edited', () => {
    const merged = change(text({}), { 'new.txt': withLines({}) });
    const later = s.write({ 'new.txt': withLines({ 12: 'edited' }) });
    assert.deepEqual([short(why(later, merged)), why(later, merged).commits], [[['new.txt', '12-12', 'rewritten', 1]], [later]]);
  });

  test('the file is not there any more', () => {
    const merged = change(text({}), text(MINE));
    s.write({ 'b.txt': 'aside\n' });
    const later = s.write({ 'a.txt': null });
    assert.deepEqual([short(why(later, merged)), why(later, merged).commits], [[['a.txt', null, 'gone', 1]], [later]]);
  });

  test('the file has another name: the lines are followed', () => {
    const merged = change(text({}), text(MINE));
    s.write({ 'a.txt': null, 'moved.txt': withLines(MINE) });
    const later = s.write({ 'moved.txt': withLines({ ...MINE, 5: 'repaired' }) });
    assert.deepEqual([short(why(later, merged)), why(later, merged).commits], [[['moved.txt', '5-5', 'rewritten', 1]], [later]]);
  });

  test('a file that is not text has no lines', () => {
    const merged = change({ 'a.bin': 'a\0b' }, { 'a.bin': 'a\0c' });
    const later = s.write({ 'a.bin': 'a\0d' });
    assert.deepEqual([short(why(later, merged)), why(later, merged).commits], [[['a.bin', null, 'rewritten', 1]], [later]]);
  });

  test('a file whose name is not plain text is still one file', () => {
    const merged = change({ 'è à.txt': withLines({}) }, { 'è à.txt': withLines(MINE) });
    const later = s.write({ 'è à.txt': withLines({ ...MINE, 5: 'x' }) });
    assert.equal(why(later, merged).places[0].file.normalize('NFC'), 'è à.txt');
  });
});

describe('which commit is named', () => {
  test('work of another branch is named by the merge that brought it, the one that a forge knows', () => {
    const merged = change(text({}), text(MINE));
    s.on('theirs', merged);
    const inner = s.write(text({ ...MINE, 5: 'theirs' }));
    s.on('line', merged);
    s.write({ 'b.txt': 'aside\n' });
    s.run('merge', '-q', '--no-ff', '-m', 'merge', 'theirs');
    const merge = s.run('rev-parse', 'HEAD');
    const last = s.write({ 'b.txt': 'more\n' });
    assert.notEqual(inner, merge);
    assert.deepEqual(why(last, merged).commits, [merge]);
  });

  test('a change that reached the release through another branch: the way from it to the release is followed', () => {
    const merged = change(text({}), text(MINE));
    const later = s.write(text({ ...MINE, 5: 'on the development branch' }));
    s.on('stable', `${merged}^`);
    s.write({ 'c.txt': 'stable\n' });
    s.run('merge', '-q', '--no-ff', '-m', 'promote', later);
    assert.deepEqual(why(s.run('rev-parse', 'HEAD'), merged).commits, [later]);
  });

  test('another change of the same task that took a part back is named too', () => {
    const merged = change(text({}), text(MINE));
    const own = s.write(text({ 5: 'repaired by the task' }));
    const answer = why(own, merged, [merged, own]);
    assert.deepEqual([short(answer), answer.commits], [[['a.txt', '25-25', 'back', 1]], [own]]);
  });

  test('the whole change was taken back: it is not held, and the commit that did it is named', () => {
    const merged = change(text({}), text(MINE));
    const back = s.write(text({}));
    assert.deepEqual([short(why(back, merged)), why(back, merged).commits], [[['a.txt', '5-5', 'back', 1], ['a.txt', '25-25', 'back', 1]], [back]]);
  });
});

describe('what no commit explains', () => {
  test('a merge that is not in the history of the release', () => {
    const merged = change(text({}), text(MINE));
    s.on('elsewhere', `${merged}^`);
    assert.deepEqual(why(s.write({ 'b.txt': 'x\n' }), merged), { cause: 'absent', places: [], commits: [] });
  });

  test('a commit that this clone has not, or that is not one', () => {
    const merged = change(text({}), text(MINE));
    for (const c of [sha('nowhere'), '--output=x']) assert.deepEqual(why(c, merged), { cause: 'clone', places: [], commits: [] });
  });

  test('a clone with a part of the history', () => {
    const merged = change(text({}), text(MINE));
    const later = s.write(text({ ...MINE, 5: 'x' }));
    s.run('push', '-q', 'origin', 'HEAD:refs/heads/narrow');
    const shallow = path.join(tempDir(), 'clone');
    git(path.dirname(shallow), ['clone', '-q', '--depth', '1', '-b', 'narrow', pathToFileURL(p.remote).href, shallow]);
    assert.equal(asking(shallow)(later, merged).cause, 'clone');
  });

  test('a change of no file', () => {
    const merged = change(text({}), {});
    assert.equal(why(s.write(text(MINE)), merged).cause, 'empty');
  });
});
