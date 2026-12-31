// M153 · every kind of change, taken back with `git revert`, and what was written after it: a generated table with
// real commits. What was taken back is never held, whatever came after it and in however many commits.
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { createContains } from '../lib/contains.mjs';
import { createGit } from '../lib/git.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { cleanTemps } from './fixtures/project.mjs';
import { platform } from './fixtures/platform.mjs';
import { sourceClone, sourceIn, withLines } from './fixtures/newer-release.mjs';

let p;
let start;
let source;
let contains;
before(async () => {
  p = await platform();
  const [commits] = sourceIn(p.remote);
  start = commits.other;
  source = sourceClone(p.remote);
  // The bit is set in the index, so that the rows are the same on Windows.
  source.run('config', 'core.fileMode', 'false');
  contains = createContains(createGit({ kernel, root: source.dir }));
});
after(async () => { await p.close(); cleanTemps(); });

const T = withLines;
const files = (list) => () => source.write(list);
const executable = (more) => () => {
  source.run('update-index', '--chmod=+x', 'a.txt');
  return source.write(more);
};

/** What the task changed: [the files before, the change]. */
const CHANGES = {
  'a line replaced': [{ 'a.txt': T({}) }, files({ 'a.txt': T({ 9: 'new' }) })],
  'an empty line replaced': [{ 'a.txt': T({ 9: '' }) }, files({ 'a.txt': T({ 9: 'if (!owner) deny()' }) })],
  'a line added': [{ 'a.txt': T({}) }, files({ 'a.txt': T({ 9: 'line 9\nif (!owner) deny()' }) })],
  'the same line added again': [{ 'a.txt': T({}) }, files({ 'a.txt': T({ 9: 'line 9\nline 9' }) })],
  'a line removed': [{ 'a.txt': T({ 9: 'line 9\nextra' }) }, files({ 'a.txt': T({}) })],
  'one of two same lines removed': [{ 'a.txt': T({ 9: 'line 9\nline 9' }) }, files({ 'a.txt': T({}) })],
  'two places of a file': [{ 'a.txt': T({}) }, files({ 'a.txt': T({ 9: 'new', 25: 'line 25\nmore' }) })],
  'a file added': [{}, files({ 'a.txt': T({}) })],
  'an empty file added': [{}, files({ 'empty.txt': '' })],
  'a file removed': [{ 'a.txt': T({}) }, files({ 'a.txt': null })],
  'a file moved': [{ 'a.txt': T({}) }, files({ 'a.txt': null, 'b.txt': T({}) })],
  'a file moved and edited': [{ 'a.txt': T({}) }, files({ 'a.txt': null, 'b.txt': T({ 9: 'new' }) })],
  'a file moved, and another one edited': [{ 'a.txt': T({}), 'c.txt': T({}) }, files({ 'a.txt': null, 'b.txt': T({ 9: 'new' }), 'c.txt': T({ 9: 'n' }) })],
  'a file made executable': [{ 'a.txt': T({}) }, executable({})],
  'a file edited and made executable': [{ 'a.txt': T({}) }, executable({ 'a.txt': T({ 9: 'new' }) })],
  'a binary file changed': [{ 'a.bin': 'x\0one' }, files({ 'a.bin': 'x\0two' })],
};

/** Every text file that is there, written again by `edit`. */
const inEach = (edit) => () => Object.fromEntries(['a.txt', 'b.txt', 'c.txt'].filter((f) => fs.existsSync(path.join(source.dir, f)))
  .map((f) => [f, edit(fs.readFileSync(path.join(source.dir, f), 'utf8'))]));
const move = () => (fs.existsSync(path.join(source.dir, 'a.txt')) ? { 'a.txt': null, 'moved.txt': fs.readFileSync(path.join(source.dir, 'a.txt'), 'utf8') } : {});

/** What was written after the revert. */
const LATER = {
  'nothing else': () => ({}),
  'work in another file': () => ({ 'z.txt': 'z\n' }),
  'work elsewhere in the file': inEach((t) => t.replace('line 20\n', 'twenty\n')),
  'work above it in the file': inEach((t) => `line 0\n${t}`),
  'the old line edited': inEach((t) => t.replace('line 9\n', 'line 9 // the old way\n')),
  'another line written there': inEach((t) => t.replace('line 9\n', 'line 9\nlog()\n')),
  'the next line edited': inEach((t) => t.replace('line 10\n', 'ten\n')),
  'the line before edited': inEach((t) => t.replace('line 8\n', 'eight\n')),
  'the file indented': inEach((t) => t.replace(/^(?=.)/gm, '  ')),
  'other line ends': inEach((t) => t.replace(/\n/g, '\r\n')),
  'the file moved': move,
};
/** After these two a change that was taken back has to be recognised, and one that was not has to be held. */
const PLAIN = ['nothing else', 'work in another file'];

const changeOf = (name) => {
  const [first, change] = CHANGES[name];
  source.on('work', start);
  source.write({ 'keep.txt': 'keep\n', ...first });
  return change();
};

for (const name of Object.keys(CHANGES)) {
  describe(name, () => {
    for (const later of Object.keys(LATER)) {
      test(`taken back, then ${later}`, () => {
        const merged = changeOf(name);
        source.run('revert', '--no-edit', merged);
        const answer = contains(source.write(LATER[later]()), merged);
        if (PLAIN.includes(later)) assert.equal(answer, 'no');
        assert.notEqual(answer, 'yes');
      });
      test(`taken back in one commit with ${later}`, () => {
        const merged = changeOf(name);
        source.run('revert', '--no-commit', merged);
        assert.notEqual(contains(source.write(LATER[later]()), merged), 'yes');
      });
    }
    for (const later of PLAIN) {
      test(`not taken back, then ${later}`, () => {
        const merged = changeOf(name);
        assert.equal(contains(source.write(LATER[later]()), merged), 'yes');
      });
    }
  });
}
