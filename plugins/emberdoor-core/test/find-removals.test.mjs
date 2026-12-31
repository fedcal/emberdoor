/** findReaches(): what a search that deletes or runs a program can reach (ROADMAP M95). */
import './fixtures/own-home.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { findReaches } from '../lib/find-removals.mjs';

const ROOT = '/work/project';
const FILE = `${ROOT}/.state/config.json`;
const reaches = (args) => findReaches(args, [FILE], (word) => [path.posix.join(ROOT, word)], (program) => program.startsWith('cat '));
const PRUNED = ['-path', './.state', '-prune', '-o', '-name', '*.json'];
const EDITS = ['-exec', 'sed', '-i', 's/a/b/', '{}', '+'];

test('a directory left out with -prune is not reached', () => {
  assert.equal(reaches(['.', ...PRUNED, ...EDITS]), false);
  assert.equal(reaches(['.', '-name', '*.json', ...EDITS]), true);
  assert.equal(reaches(['.', '-name', '*.json', '-exec', 'cat', '{}', '+']), false);
});

test('where the search goes depth first, -prune leaves nothing out', () => {
  assert.equal(reaches(['.', ...PRUNED, '-delete']), true, '-delete goes depth first');
  assert.equal(reaches(['.', ...PRUNED, '-depth', ...EDITS]), true);
  for (const option of ['-d', '-dx', '-xd']) assert.equal(reaches([option, '.', ...PRUNED, ...EDITS]), true, option);
});

test('a pattern is compared with the path as the search shows it, whichever way it writes the start', () => {
  assert.equal(reaches(['.', '-not', '-path', './.state/*', '-name', '*.json', '-delete']), false);
  assert.equal(reaches(['.//', '-not', '-path', './.state/*', '-name', '*.json', '-delete']), true);
  assert.equal(reaches(['./', '-not', '-path', './.state/*', '-name', '*.json', '-delete']), false);
});
