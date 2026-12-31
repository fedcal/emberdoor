// M157 · an item changes hands while somebody works on it: REQ-DELIV-028.
import { test, beforeEach, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { run } from '../lib/cli.mjs';
import { pick } from '../lib/pick.mjs';
import { cycle } from './fixtures/cycle.mjs';
import { at, person } from './fixtures/history.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { git } from './fixtures/platform.mjs';
import { cleanTemps } from './fixtures/project.mjs';

const ITEM = 'ORD-142';
const SECOND = person('557058:bb', 'jira');
let c;
beforeEach(async () => { c = await cycle(); c.upTo(6); });
afterEach(async () => { await c?.close(); c = null; });
after(cleanTemps);

const ctx = (root) => c.p.ctx(root, { seams: undefined, now: () => Date.parse(at(600)) });
const picks = (root, options = {}) => pick(ctx(root), { key: ITEM, ...options });
async function command(root, args) {
  const lines = [];
  const { env, http } = ctx(root);
  const code = await run(args, { root, kernel, env, http, out: (s) => lines.push(s), errOut: () => {} });
  return { code, out: lines.join('\n') };
}
/** The first person picks it, works, and pushes one of two commits. Then the tracker gives it to the second one. */
async function handedOver() {
  const first = c.p.clone();
  const { worktree, branch } = await picks(first);
  const commit = (file) => {
    fs.writeFileSync(path.join(worktree, file), 'work\n');
    git(worktree, ['add', '-A']);
    git(worktree, ['commit', '-q', '-m', file]);
    return git(worktree, ['rev-parse', 'HEAD']);
  };
  const pushed = commit('pushed.txt');
  git(worktree, ['push', '-q', c.p.remote, branch]);
  commit('kept.txt');
  await c.reconcile({ task: ITEM });
  assert.equal((await command(worktree, ['status'])).code, 0, 'while they have it, everything works');
  const { tasks } = c.p.state;
  tasks[ITEM] = { ...tasks[ITEM], branches: [{ at: at(10), ref: `branch/${branch}` }], items: [...tasks[ITEM].items, { state: 'in-progress', assignee: SECOND, at: at(30), ref: `item/${ITEM}` }] };
  await c.reconcile({ task: ITEM });
  return { first, worktree, branch, pushed };
}

test('the worktree of the first person is refused, with who has the item now', async () => {
  const { first, worktree } = await handedOver();
  for (const args of [['status'], ['status', '--json'], ['evidence'], ['reconcile', '--task', ITEM], ['check', '--json']]) {
    const r = await command(worktree, args);
    assert.equal(r.code, 1, args.join(' '));
    assert.match(r.out, /557058:bb/, args.join(' '));
  }
  assert.equal((await command(first, ['status'])).code, 0, 'the rest of their clone is their own');
  const again = await picks(first);
  assert.deepEqual([again.exitCode, /--as/.test(again.reason)], [1, true], 'picking it again does not take it back');
});

test('the second person starts from the commits that were pushed, and may work', async () => {
  const { branch, pushed } = await handedOver();
  const second = c.p.clone();
  const r = await picks(second);
  assert.deepEqual([r.exitCode, r.branch, r.startsFrom, r.commit], [0, branch, 'pushed', pushed], r.reason);
  assert.ok(fs.existsSync(path.join(r.worktree, 'pushed.txt')));
  assert.ok(!fs.existsSync(path.join(r.worktree, 'kept.txt')), 'what was not pushed is not there');
  assert.equal((await command(r.worktree, ['status'])).code, 0);
});

test('an item that is merged already goes on as before, whoever gets it', async () => {
  const { worktree } = await handedOver();
  c.upTo(85);
  await c.reconcile({ task: ITEM });
  const before = c.p.record();
  const { tasks } = c.p.state;
  tasks[ITEM] = { ...tasks[ITEM], items: [...tasks[ITEM].items, { state: 'in-progress', assignee: SECOND, at: at(84), ref: `item/${ITEM}` }] };
  await c.reconcile({ task: ITEM });
  assert.deepEqual(c.p.record(), before);
  assert.doesNotMatch((await command(worktree, ['status'])).out, /was given to/);
});

test('when the platform cannot be asked, what the record says counts', async () => {
  const { worktree } = await handedOver();
  c.p.state.tasks[ITEM] = { raw: { status: 500, json: {} } };
  const r = await command(worktree, ['status']);
  assert.doesNotMatch(r.out, /was given to/, 'the record has no step with the new assignee yet, so nothing is claimed');
});
