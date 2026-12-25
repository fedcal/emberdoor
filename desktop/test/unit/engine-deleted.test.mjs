/** A phase that takes a file away has delivered that change, when git says that the commit has it no more. Against a real repository. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, rename, rm, symlink } from 'node:fs/promises';
import path from 'node:path';
import { createProject, DOCUMENT, RUN, WHOLE } from '../engine/claude-project.mjs';

/** What `phase` delivers when its handoff names these files. */
async function phaseOf(t) {
  const project = await createProject(t);
  const { results, order, hand } = project;
  let before = await results.resultsNow(order('code'));
  return {
    ...project,
    again: async () => { before = await results.resultsNow(order('code')); },
    said: async (phase, ...names) => { await hand(1, { artifacts: names.map((name) => ({ path: name })) }); return results.delivered(order(phase), before, RUN); },
    away: (name) => rm(path.join(project.folder, name), { recursive: true }),
  };
}

test('a file that the commit took away is delivered, alone or beside others, in each phase that commits', async (t) => {
  const { said, away, put, commit, git } = await phaseOf(t);
  await away('src/a.txt');
  await put('src/b.txt', 'new\n');
  commit('b takes the place of a');
  const listed = git('diff', '--name-only', '--no-renames', 'HEAD~1..HEAD').split('\n');
  assert.deepEqual(listed, ['src/a.txt', 'src/b.txt'], 'the list of the skill has both');
  for (const phase of ['tests', 'code', 'documents', 'changes']) assert.deepEqual([await said(phase, ...listed), await said(phase, 'src/a.txt')], ['passed', 'passed'], phase);
});

test('one that git does not call deleted is missing', async (t) => {
  const { said, away, put, commit, folder } = await phaseOf(t);
  await away('src/a.txt');
  assert.equal(await said('code', 'src/a.txt'), 'missing', 'it is gone from the disk, and the commit still has it');
  await put('src/passing.txt', 'x\n');
  commit('one goes, one comes');
  await away('src/passing.txt');
  commit('and that one goes too');
  assert.equal(await said('code', 'src/a.txt'), 'passed');
  for (const name of ['src/passing.txt', 'src/never.txt', 'src', '../orders/src/a.txt', path.join(folder, 'src', 'a.txt')]) assert.equal(await said('code', 'src/a.txt', name), 'missing', name);
  await put('src/a.txt', 'one\n');
  assert.equal(await said('code', 'src/a.txt'), 'missing', 'it is on the disk again, and in no commit');
});

test('one that was away before the start is no work of this phase', async (t) => {
  const { said, away, commit, again } = await phaseOf(t);
  await away('src/a.txt');
  commit('earlier');
  await again();
  assert.equal(await said('code', 'src/a.txt'), 'missing');
});

test('a folder that became a link out of the project is no delivery, whatever went away with it', { skip: process.platform === 'win32' && 'a link needs a right that the test does not have' }, async (t) => {
  const { said, commit, folder, home, git } = await phaseOf(t);
  await mkdir(path.join(home, 'outside'));
  await rename(path.join(folder, 'src', 'a.txt'), path.join(home, 'outside', 'a.txt'));
  await rm(path.join(folder, 'src'), { recursive: true });
  await symlink(path.join(home, 'outside'), path.join(folder, 'src'));
  commit('a link in the place of the folder');
  const listed = git('diff', '--name-only', '--no-renames', 'HEAD~1..HEAD').split('\n');
  assert.deepEqual([listed, await said('code', ...listed)], [['src', 'src/a.txt'], 'missing']);
});

test('an analysis is never delivered by taking it away', async (t) => {
  const { said, away, put, commit, again } = await phaseOf(t);
  await put(DOCUMENT, WHOLE);
  commit('an analysis');
  await again();
  await away(DOCUMENT);
  commit('and away');
  assert.deepEqual([await said('analysis', DOCUMENT), await said('analysis-changes', DOCUMENT)], ['missing', 'missing']);
});
