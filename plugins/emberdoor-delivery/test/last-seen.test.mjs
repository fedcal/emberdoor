// M153 · two looks in one clone, a terminal and the app: the mark of the last record seen only goes on. If it went back, a
// record that loses the newest steps afterwards would not be noticed: REQ-DELIV-017.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

import { loadPlatforms } from '../lib/data.mjs';
import { createGit } from '../lib/git.mjs';
import { openRecord } from '../lib/record-git.mjs';
import { reconcile } from '../lib/reconcile.mjs';
import { repositoryOf } from '../lib/repository.mjs';
import { verifyLedger } from '../lib/verify-ledger.mjs';
import { releaseFacts } from './fixtures/history.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { git, platform } from './fixtures/platform.mjs';
import { cleanTemps, tenant } from './fixtures/project.mjs';

const BRANCH = 'refs/heads/emberdoor/delivery';
const release = (id) => ({ ...releaseFacts(), id, ref: `release/${id}` });

const NOW = '2026-12-24T10:00:00Z';

let p;
let root;
let back;
/** What the second look adds to the record: the steps and results of a release of its own. */
let added;
const mark = () => git(root, ['rev-parse', 'refs/emberdoor/delivery']);
const onRemote = () => git(p.remote, ['rev-parse', BRANCH]);
const look = (id, spawn) => reconcile(p.ctx(root, spawn ? { spawn } : {}), { release: id });

before(async () => {
  p = await platform({ releases: Object.fromEntries(['r-1', 'r-2', 'r-3', 'r-4'].map((id) => [id, release(id)])) });
  root = p.clone();
  await look('r-1');
  // Another machine writes a release, so this clone has something to move its mark to.
  assert.equal((await reconcile(p.ctx(p.clone()), { release: 'r-2' })).exitCode, 0);
  back = p.keep(root);
  const had = p.record();
  await look('r-3');
  added = Object.entries(p.record()).filter(([file]) => !(file in had)).map(([file, text]) => ({ path: file, bytes: Buffer.from(`${text}\n`) }));
});
after(async () => { await p.close(); cleanTemps(); });

/** A whole look in the same clone, from the first question to the mark. It has to end inside one git call of the other one, so nothing in it may wait. */
function second() {
  const record = openRecord({ git: createGit({ root, kernel, env: p.home() }), repository: repositoryOf(tenant().forge, loadPlatforms()) });
  assert.equal(record.fetchHead().status, 'ok');
  const { status, tip, rewritten } = record.refresh(NOW);
  assert.deepEqual([status, rewritten], ['ok', false]);
  const { id: commit } = record.commit(tip, added);
  assert.equal(record.push(commit), 'pushed');
  record.pushed(commit, NOW);
  assert.equal(mark(), commit);
}

/** One look, with the second one before its git call number `moment`; which it has to make. */
async function interrupted(id, moment) {
  back();
  let n = 0;
  const report = await look(id, (program, args, options) => {
    if (n === moment) second();
    n += 1;
    return spawnSync(program, args, options);
  });
  assert.ok(n > moment, `only ${n} git calls`);
  return report;
}

describe('a second look in the same clone ends while the first one runs, before any of its git calls', () => {
  /** The git commands of a look that nobody interrupts, by name. */
  const callsOf = async (id) => {
    const calls = [];
    back();
    await look(id, (program, args, options) => { calls.push(args.find((a, i) => !a.startsWith('-') && args[i - 1] !== '-c')); return spawnSync(program, args, options); });
    return calls;
  };

  for (const [what, id, first] of [['the first one has nothing to write', 'r-1', 'rev-parse'], ['the first one writes too, from its commit on', 'r-4', 'commit-tree']]) {
    test(`${what}: the mark is on the newest record`, async () => {
      const calls = await callsOf(id);
      const moments = calls.map((_, i) => i).slice(calls.indexOf(first));
      assert.ok(moments.length >= 5 && calls.at(-1) !== first, calls.join(' '));
      const wrong = [];
      for (const moment of moments) {
        const report = await interrupted(id, moment);
        if (mark() !== onRemote()) wrong.push([moment, calls[moment], report.exitCode]);
      }
      assert.deepEqual(wrong, []);
    });
  }

  test('the branch loses the newest steps after that: the next look says so', async () => {
    const moment = (await callsOf('r-1')).indexOf('update-ref');
    assert.ok(moment > 0, 'this look moves the mark');
    await interrupted('r-1', moment);
    assert.equal(verifyLedger(p.ctx(root)).exitCode, 0);
    git(p.remote, ['update-ref', BRANCH, `${onRemote()}^`]);
    const next = await look('r-1');
    assert.deepEqual([next.exitCode, /rewritten or removed/.test(next.reason)], [1, true], JSON.stringify(next));
  });
});
