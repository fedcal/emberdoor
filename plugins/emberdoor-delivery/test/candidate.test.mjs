// M154 · a candidate belongs to its source tree, and a receipt to its commit: REQ-DELIV-036, -038. Real git, in throwaway repositories.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { createCandidates } from '../lib/candidate.mjs';
import { createGit } from '../lib/git.mjs';
import { reduce } from '../lib/receipt-evidence.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { cleanTemps, tempDir } from './fixtures/project.mjs';
import { git } from './fixtures/platform.mjs';
import { at } from './fixtures/history.mjs';
import { receiptFor } from './fixtures/receipts.mjs';

after(cleanTemps);

/** A repository with a main branch and a branch of one task, whose last commit was built, tested and has a receipt. */
function repository() {
  const root = tempDir();
  const g = (...args) => git(root, args);
  const write = (file, text) => { fs.writeFileSync(path.join(root, file), text); g('add', '-A'); g('commit', '-q', '-m', file); return g('rev-parse', 'HEAD'); };
  g('init', '-q', '-b', 'main');
  write('shared.txt', '1\n2\n3\n4\n5\n6\n7\n8\n9\n');
  g('checkout', '-q', '-b', 'task');
  write('a.txt', 'a');
  const tested = write('shared.txt', 'one\n2\n3\n4\n5\n6\n7\n8\n9\n');
  const evidence = new Map();
  const add = (commit, edit) => evidence.set(commit, reduce(receiptFor(commit, edit), { tenant: 'orders', commit, tree: g('rev-parse', `${commit}^{tree}`), publishedAt: at(50) }));
  const look = () => createCandidates({
    git: createGit({ root, kernel, env: process.env }), root, kernel, evidence,
    main: () => ({ commits: g('rev-list', '--first-parent', 'main').split('\n'), complete: true }),
  });
  const candidate = (commit) => ({ commit, tree: g('rev-parse', `${commit}^{tree}`), digests: [] });
  add(tested);
  return { root, g, write, tested, add, look, candidate, evidence };
}

/** The three ways in which a platform merges, each giving the commit that main has after it. */
const MERGES = {
  squash: ({ g }) => { g('checkout', '-q', 'main'); g('merge', '-q', '--squash', 'task'); g('commit', '-q', '-m', 'squashed'); return g('rev-parse', 'HEAD'); },
  'merge commit': ({ g }) => { g('checkout', '-q', 'main'); g('merge', '-q', '--no-ff', '-m', 'merged', 'task'); return g('rev-parse', 'HEAD'); },
  rebase: ({ g }) => { g('checkout', '-q', '-B', 'copy', 'task'); g('rebase', '-q', '--force-rebase', 'main'); g('checkout', '-q', 'main'); g('merge', '-q', '--ff-only', 'copy'); return g('rev-parse', 'HEAD'); },
};

describe('the candidate of a merged branch', () => {
  for (const [name, merge] of Object.entries(MERGES)) {
    test(`is kept after a ${name} when the branch was up to date`, () => {
      const r = repository();
      const merged = merge(r);
      assert.equal(r.look().keeps(r.candidate(r.tested), merged).status, 'pass');
    });

    test(`is lost after a ${name} when main had moved, also without a conflict`, () => {
      const r = repository();
      r.g('checkout', '-q', 'main');
      r.write('b.txt', 'b');
      const merged = merge(r);
      const said = r.look().keeps(r.candidate(r.tested), merged);
      assert.equal(said.status, 'fail');
      assert.match(said.reason, /not the one that was built and tested/);
    });
  }

  test('a commit that this clone has not is could-not-measure', () => {
    const r = repository();
    assert.equal(r.look().keeps(r.candidate(r.tested), 'f'.repeat(40)).status, 'could-not-measure');
  });
});

describe('the receipt after an update from main', () => {
  /** main moves with `text` in `file`; the branch takes it in with a merge or a rebase. */
  function updated(how, { file = 'b.txt', text = 'b', resolve = null } = {}) {
    const r = repository();
    r.g('checkout', '-q', 'main');
    r.write(file, text);
    r.g('checkout', '-q', 'task');
    if (resolve === null) r.g(...(how === 'merge' ? ['merge', '-q', '-m', 'update', 'main'] : ['rebase', '-q', 'main']));
    else {
      try { r.g('merge', '-q', '-m', 'update', 'main'); assert.fail('there should be a conflict'); } catch (err) { assert.match(String(err), /git merge/); }
      fs.writeFileSync(path.join(r.root, file), resolve);
      r.g('add', '-A');
      r.g('commit', '-q', '-m', 'solved by hand');
    }
    return { ...r, now: r.g('rev-parse', 'HEAD') };
  }

  for (const how of ['merge', 'rebase']) {
    test(`by ${how}, with no conflict, is carried over, and says from where`, () => {
      const r = updated(how);
      const said = r.look().receipt(r.candidate(r.now));
      assert.deepEqual([said.status, said.carriedFrom, said.ref], ['pass', r.tested, `evidence/${r.tested}/receipt.json`], said.reason);
    });
  }

  test('both sides changed one file, in different places: git merges it alone, so it is carried over', () => {
    const r = updated('merge', { file: 'shared.txt', text: '1\n2\n3\n4\n5\n6\n7\n8\nnine\n' });
    assert.equal(r.look().receipt(r.candidate(r.now)).status, 'pass');
  });

  test('with a conflict that a person solved, a new receipt is needed', () => {
    const r = updated('merge', { file: 'shared.txt', text: 'uno\n2\n3\n4\n5\n6\n7\n8\n9\n', resolve: 'one\n2\n3\n4\n5\n6\n7\n8\n9\n' });
    assert.equal(r.look().receipt(r.candidate(r.now)).status, 'fail');
    r.add(r.now);
    assert.equal(r.look().receipt(r.candidate(r.now)).status, 'pass');
  });

  test('with one more change after the update, or slipped into the merge, it is not carried over', () => {
    const r = updated('merge');
    const more = r.write('c.txt', 'c');
    assert.equal(r.look().receipt(r.candidate(more)).status, 'fail');
    const slipped = updated('merge');
    fs.writeFileSync(path.join(slipped.root, 'c.txt'), 'c');
    slipped.g('add', '-A');
    slipped.g('commit', '-q', '--amend', '--no-edit');
    assert.equal(slipped.look().receipt(slipped.candidate(slipped.g('rev-parse', 'HEAD'))).status, 'fail');
  });

  test('work of the branch that no receipt covers does not count as main, also once it was merged', () => {
    const r = repository();
    const extra = r.write('c.txt', 'c');
    r.g('commit', '-q', '--allow-empty', '-m', 'nothing');
    const last = r.g('rev-parse', 'HEAD');
    assert.equal(r.look().receipt(r.candidate(last)).status, 'fail');
    r.g('checkout', '-q', 'main');
    r.g('merge', '-q', '--ff-only', 'task');
    assert.notEqual(r.look().receipt(r.candidate(last)).status, 'pass');
    assert.notEqual(r.look().receipt(r.candidate(extra)).status, 'pass');
  });

  test('a merge program that the project names is never started', () => {
    const r = updated('merge', { file: 'shared.txt', text: '1\n2\n3\n4\n5\n6\n7\n8\nnine\n' });
    const mark = path.join(r.root, 'started');
    r.g('config', 'merge.evil.driver', `touch '${mark.replaceAll('\\', '/')}'`);
    fs.writeFileSync(path.join(r.root, '.git', 'info', 'attributes'), '* merge=evil\n');
    assert.equal(r.look().receipt(r.candidate(r.now)).status, 'could-not-measure');
    assert.ok(!fs.existsSync(mark));
  });
});

describe('a receipt in the record is not believed as it is', () => {
  test('uncommitted files, another state, no command that passed, an unmet criterion, another tree', () => {
    const edits = {
      uncommittedFiles: (e) => { e.uncommittedFiles = 2; }, completed: (e) => { e.state = 'completed'; }, 'no command': (e) => { e.commands = []; },
      failed: (e) => { e.commands[0].result = 'fail'; }, unmet: (e) => { e.acceptance = { met: [], unmet: ['AC-1'], unverified: [] }; }, tree: (e) => { e.tree = 'f'.repeat(40); },
    };
    for (const [name, edit] of Object.entries(edits)) {
      const r = repository();
      edit(r.evidence.get(r.tested));
      const said = r.look().receipt(r.candidate(r.tested));
      assert.equal(said.status, 'fail', name);
      assert.ok(said.reason, name);
    }
  });

  test('one that was published later does not count before its time, and a false tree of the candidate counts never', () => {
    const r = repository();
    assert.equal(r.look().receipt(r.candidate(r.tested), at(49)).status, 'fail');
    assert.equal(r.look().receipt(r.candidate(r.tested), at(50)).status, 'pass');
    assert.equal(r.look().receipt({ ...r.candidate(r.tested), tree: 'f'.repeat(40) }).status, 'fail');
  });
});
