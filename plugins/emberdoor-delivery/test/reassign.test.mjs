// M157 · an item changes hands while somebody works on it: REQ-DELIV-028.
import { test, beforeEach, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { bytesOf, hashOf } from '../lib/advance.mjs';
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
  const { env, http, now } = ctx(root);
  const code = await run(args, { root, kernel, env, http, now, out: (s) => lines.push(s), errOut: () => {} });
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
  assert.equal(JSON.parse((await command(worktree, ['status', '--json'])).out).experimental, true, 'a refusal carries the mark too');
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
  assert.deepEqual([r.code, /557058:bb/.test(r.out)], [1, true]);
});

test('the next run records a new number of the assignment, and status names both people', async () => {
  const { first } = await handedOver();
  const steps = Object.entries(c.p.record()).filter(([f]) => f.startsWith(`tasks/${ITEM}/`)).map(([, t]) => JSON.parse(t));
  assert.equal(Math.max(...steps.map((s) => s.assignment ?? 0)), 2);
  const text = (await command(first, ['status', '--fetch'])).out;
  assert.ok(text.includes('557058:aa') && text.includes('557058:bb') && /did not push is not visible/.test(text), text);
  const { tasks: [t] } = JSON.parse((await command(first, ['status', '--json'])).out);
  assert.deepEqual([t.assignment, t.assignee.accountId, t.assignedBefore.accountId], [2, '557058:bb', '557058:aa']);
  assert.equal((await c.reconcile({ task: ITEM })).subjects[0].outcome, 'ok', 'and the next run gives the same steps again');
});

test('a change of hands that a hand wrote in the record is refused', async () => {
  await c.reconcile({ task: ITEM });
  const [file, text] = Object.entries(c.p.record()).filter(([f]) => f.startsWith(`tasks/${ITEM}/`)).sort(([a], [b]) => Number(a.match(/(\d+)\.json/)[1]) - Number(b.match(/(\d+)\.json/)[1])).at(-1);
  const last = JSON.parse(text);
  const forged = { ...last, seq: last.seq + 1, previous: hashOf(`${text}\n`), from: last.to, assignment: 2, cause: { kind: 'assignee', ref: `item/${ITEM}` }, evidence: [{ kind: 'item', ref: `item/${ITEM}`, status: 'ready', account: SECOND }] };
  c.addToRecord(file.replace(/\d+\.json$/, `${forged.seq}.json`), bytesOf(forged));
  const r = await c.reconcile({ task: ITEM });
  assert.deepEqual([r.problems, r.subjects[0].outcome], [[], 'refused'], r.reason);
});
