// M153 · whether a commit still holds a merged change, with real commits.
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { createContains } from '../lib/contains.mjs';
import { createGit } from '../lib/git.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { cleanTemps, tempDir } from './fixtures/project.mjs';
import { git, platform } from './fixtures/platform.mjs';
import { sha } from './fixtures/history.mjs';
import { CHANGE, sourceClone, sourceIn, withLines } from './fixtures/newer-release.mjs';

let p;
let commits;
let source;
let contains;
before(async () => {
  p = await platform();
  [commits] = sourceIn(p.remote);
  source = sourceClone(p.remote);
  contains = createContains(createGit({ kernel, root: source.dir }));
});
after(async () => { await p.close(); cleanTemps(); });

/** A change on top of `start`, and what was written after it. */
const after2 = (first, change, later) => {
  source.on('work', commits.other);
  source.write(first);
  const merged = source.write(change);
  return contains(source.write(later), merged);
};
const SHIFTED = { 1: 'line 0\nline 1' };

describe('a release holds a change', () => {
  const cases = {
    'the merge itself': ['merge', 'yes'],
    'other work in the same file': ['later', 'yes'],
    'other work on the very line of the change': ['repaired', 'unknown'],
    'a revert, and other work after it': ['reverted', 'no'],
    'a branch that never had it': ['other', 'no'],
    'one of its places is back as it was': ['inPart', 'unknown'],
    'a commit that this clone has not': ['nowhere', 'unknown'],
  };
  for (const [title, [name, expected]] of Object.entries(cases)) test(title, () => assert.equal(contains(commits[name], commits.merge), expected));

  test('reverted, and brought again', () => {
    source.on('again', commits.reverted);
    assert.equal(contains(source.write({ 'order.txt': withLines(CHANGE), 'new.txt': 'new\n' }), commits.merge), 'yes');
  });

  test('a merge that this clone has not', () => assert.equal(contains(commits.merge, sha('nowhere')), 'unknown'));
  test('something that is not a commit id', () => assert.equal(contains('--output=x', commits.merge), 'unknown'));
});

describe('place by place', () => {
  const text = (changed) => ({ 'a.txt': withLines(changed) });
  const rows = [
    ['a line was added, and taken out with the file longer above', text({}), text({ 9: 'line 9\nadded' }), text(SHIFTED), 'no'],
    ['a line was added, and rewritten', text({}), text({ 9: 'line 9\nadded' }), text({ 9: 'line 9\nadded, repaired' }), 'unknown'],
    ['a line was added, and the one after it changed', text({}), text({ 9: 'line 9\nadded' }), text({ 9: 'line 9\nadded', 10: 'ten' }), 'yes'],
    ['three lines were added, and one of them taken out', text({}), text({ 9: 'line 9\none\ntwo\nthree' }), text({ 9: 'line 9\none\nthree' }), 'unknown'],
    ['three lines were added, and one of them rewritten', text({}), text({ 9: 'line 9\none\ntwo\nthree' }), text({ 9: 'line 9\none\n2\nthree' }), 'unknown'],
    ['a line was added, and taken out together with a change of the next one', text({}), text({ 9: 'line 9\nadded' }), text({ 10: 'line ten' }), 'unknown'],
    ['a line was added, and made a comment', text({}), text({ 9: 'line 9\ndeny()' }), text({ 9: 'line 9\n// deny()' }), 'unknown'],
    ['a line was removed, and is back', text({ 9: 'line 9\nextra' }), text({}), text({ ...SHIFTED, 9: 'line 9\nextra', 20: 'other' }), 'no'],
    ['a line was removed, and stays so', text({ 9: 'line 9\nextra' }), text({}), text({ ...SHIFTED, 20: 'other' }), 'yes'],
    ['a line was removed, and another one is there', text({ 9: 'line 9\nextra' }), text({}), text({ 9: 'line 9\nother' }), 'unknown'],
    ['a line was replaced, and the old one is back beside the new one', text({}), text({ 9: 'new 9' }), text({ 9: 'new 9\nline 9' }), 'unknown'],
    ['a line was replaced, and later removed with nothing in its place', text({}), text({ 9: 'new 9' }), { 'a.txt': withLines({ 9: 'X' }).replace('X\n', '') }, 'unknown'],
    ['one of two lines side by side is back', text({}), text({ 9: 'new 9', 10: 'new 10' }), text({ 9: 'new 9 repaired' }), 'unknown'],
    ['only the lines around it changed', text({}), text({ 9: 'new 9' }), text({ 9: 'new 9', 7: 'x', 11: 'y' }), 'yes'],
    ['the file was moved', text({}), text({ 9: 'new 9' }), { 'a.txt': null, 'b.txt': withLines({ 9: 'new 9' }) }, 'yes'],
    ['the file was moved, and the change taken back', text({}), text({ 9: 'new 9' }), { 'a.txt': null, 'b.txt': withLines({}) }, 'no'],
    ['the file was removed', text({}), text({ 9: 'new 9' }), { 'a.txt': null }, 'unknown'],
    ['the change moved a file, and somebody edited it', text({}), { 'a.txt': null, 'b.txt': withLines({}) }, { 'b.txt': withLines({ 9: 'x' }) }, 'yes'],
    ['the change moved a file, and somebody moved it again', text({}), { 'a.txt': null, 'b.txt': withLines({}) }, { 'b.txt': null, 'c.txt': withLines({}) }, 'unknown'],
    ['the change moved a file, and both names are there', text({}), { 'a.txt': null, 'b.txt': withLines({}) }, text({}), 'unknown'],
    ['a new file was removed', {}, text({}), { 'a.txt': null }, 'no'],
    ['a new file was moved', {}, text({}), { 'a.txt': null, 'b.txt': withLines({}) }, 'yes'],
    ['a new file got more lines', {}, text({}), text({ 3: 'line 3\nmore', 30: 'line 30\nmore' }), 'yes'],
    ['a line of a new file was changed', {}, text({}), text({ 3: 'z' }), 'unknown'],
    ['a new file lost some of its lines', {}, text({}), { 'a.txt': withLines({}).slice(0, 40) }, 'unknown'],
    ['a removed file is back', text({}), { 'a.txt': null }, text({}), 'no'],
    ['a removed file is back, with other lines', text({}), { 'a.txt': null }, text({ 9: 'x' }), 'unknown'],
    ['a removed file stays so', text({}), { 'a.txt': null }, { 'b.txt': 'x\n' }, 'yes'],
    ['a binary file was changed again', { a: 'x\0one' }, { a: 'x\0two' }, { a: 'x\0three' }, 'unknown'],
    ['a binary file is back', { a: 'x\0one' }, { a: 'x\0two' }, { a: 'x\0one' }, 'no'],
    ['a name with a quote and a line end', { 'a "b\nc': withLines({}) }, { 'a "b\nc': withLines({ 9: 'new 9' }) }, { 'a "b\nc': withLines({}) }, 'no'],
    ['a change that changed no file proves nothing', text({}), {}, text({ 3: 'z' }), 'unknown'],
  ].filter(([title]) => process.platform !== 'win32' || !title.includes('line end'));
  for (const [title, first, change, later, expected] of rows) test(`${title}: ${expected}`, () => assert.equal(after2(first, change, later), expected));
});

describe('another change of the same task wrote on the lines of the first one', () => {
  const text = (changed) => ({ 'a.txt': withLines(changed) });
  /** The first change, and what follows it: each `own` one is a merged change of the task as well. */
  const story = (first, change, ...steps) => {
    source.on('work', commits.other);
    source.write(first);
    const merged = source.write(change);
    const later = steps.map(({ own, files }) => ({ own, commit: source.write(files) }));
    return contains(later.at(-1).commit, merged, [merged, ...later.filter((x) => x.own).map((x) => x.commit)]);
  };
  const own = (files) => ({ own: true, files });
  const other = (files) => ({ own: false, files });
  const NEW = text({ 9: 'new 9' });
  const rows = [
    ['it wrote on them', [text({}), NEW, own(text({ 9: 'better 9' }))], 'yes'],
    ['it wrote on them, and the file grew before and after', [text({}), NEW, other(text({ ...SHIFTED, 9: 'new 9' })), own(text({ ...SHIFTED, 9: 'better 9\nand more' })), other(text({ ...SHIFTED, 9: 'better 9\nand more', 20: 'x' }))], 'yes'],
    ['two of them wrote on them', [text({}), NEW, own(text({ 9: 'better 9' })), other(text({ 9: 'better 9', 20: 'x' })), own(text({ 9: 'best 9', 20: 'x' }))], 'yes'],
    ['it took one of two lines back', [text({}), text({ 9: 'new 9', 10: 'new 10' }), own(text({ 9: 'better 9' }))], 'unknown'],
    ['it took them back',[text({}), NEW, own(text({}))], 'no'],
    ['somebody else had taken them back before', [text({}), NEW, other(text({})), own(text({ 9: 'better 9' }))], 'unknown'],
    ['somebody else wrote on what it wrote', [text({}), NEW, own(text({ 9: 'better 9' })), other(text({ 9: 'worse 9' }))], 'unknown'],
    ['it wrote on one of two lines, and somebody else on the other', [text({}), text({ 9: 'new 9', 10: 'new 10' }), own(text({ 9: 'better 9', 10: 'new 10' })), other(text({ 9: 'better 9', 10: 'worse 10' }))], 'unknown'],
    ['it wrote in a new file', [{}, text({}), own(text({ 9: 'better 9' }))], 'yes'],
    ['the file was away in between', [text({}), NEW, other({ 'a.txt': null, 'z.txt': 'z\n' }), own(text({ 9: 'better 9' }))], 'unknown'],
  ];
  for (const [title, [first, change, ...steps], expected] of rows) test(`${title}: ${expected}`, () => assert.equal(story(first, change, ...steps), expected));
});

test('a partial clone is not asked, because an old git would bring what is missing from the network', () => {
  const partial = path.join(tempDir(), 'clone');
  git(path.dirname(partial), ['clone', '-q', p.remote, partial]);
  git(partial, ['config', 'remote.origin.promisor', 'true']);
  const asked = [];
  const real = createGit({ kernel, root: partial });
  assert.equal(createContains((args, more) => { asked.push(args[0]); return real(args, more); })(commits.later, commits.merge), 'unknown');
  assert.deepEqual(asked, ['config']);
});

test('a clone that holds a part of the history says that it cannot tell', () => {
  const shallow = path.join(tempDir(), 'clone');
  git(path.dirname(shallow), ['clone', '-q', '--depth', '1', '--no-single-branch', pathToFileURL(p.remote).href, shallow]);
  const here = createContains(createGit({ kernel, root: shallow }));
  assert.deepEqual([here(commits.other, commits.merge), here(commits.merge, commits.merge)], ['unknown', 'unknown']);
});
