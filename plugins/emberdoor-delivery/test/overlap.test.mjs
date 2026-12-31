// M154 · two open tasks that touch the same files: REQ-DELIV-032. The refusal at `pick` comes with M157.
import { test, describe, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { overlapsOf } from '../lib/overlap.mjs';
import { reconcile } from '../lib/reconcile.mjs';
import { renderStatus } from '../lib/render.mjs';
import { status } from '../lib/status.mjs';
import { cleanTemps } from './fixtures/project.mjs';
import { git, platform } from './fixtures/platform.mjs';
import { at, taskFacts } from './fixtures/history.mjs';

let p;
afterEach(async () => { await p?.close(); p = null; });
after(cleanTemps);

/** A branch in `root` that changes `files` ({ name: text, or null to delete it }), and its commit. */
function branch(root, name, files) {
  git(root, ['checkout', '-q', '-b', name, 'main']);
  for (const [file, text] of Object.entries(files)) {
    const to = path.join(root, ...file.split('/'));
    fs.mkdirSync(path.dirname(to), { recursive: true });
    if (text === null) fs.rmSync(to); else fs.writeFileSync(to, text);
  }
  git(root, ['add', '-A']);
  git(root, ['commit', '-q', '-m', name]);
  const commit = git(root, ['rev-parse', 'HEAD']);
  git(root, ['checkout', '-q', 'main']);
  return commit;
}
/** A task with an open change whose last commit is `commit`. */
const open = (id, commit) => taskFacts((f) => {
  Object.assign(f, { id, candidates: [], tests: [], deployments: [], observations: [] });
  f.items = f.items.map((i) => ({ ...i, ref: `item/${id}` }));
  Object.assign(f.changes[0], { merged: null, heads: [{ commit, at: at(20) }] });
});

/** The fixture platform with three open tasks, recorded; `files` says what each changes. */
async function recorded(files) {
  p = await platform();
  const root = p.clone();
  const ids = Object.keys(files);
  for (const id of ids) {
    p.state.tasks[id] = open(id, branch(root, id, files[id]));
    assert.equal((await reconcile(p.ctx(root), { task: id })).exitCode, 0);
  }
  return root;
}

test('two tasks with a file in common are shown with that file, and with no other', async () => {
  const root = await recorded({ 'ORD-1': { 'a/same.txt': '1', 'one.txt': '1' }, 'ORD-2': { 'a/same.txt': '2', 'two.txt': '2' }, 'ORD-3': { 'three.txt': '3' } });
  const r = status(p.ctx(root));
  assert.deepEqual([r.exitCode, r.overlaps, r.notCompared], [0, [{ tasks: ['ORD-1', 'ORD-2'], files: ['a/same.txt'] }], []]);
  assert.match(renderStatus(r), /Both ORD-1 and ORD-2 change:\n {2}a\/same\.txt\n/);
  assert.doesNotMatch(renderStatus(r), /one\.txt|three\.txt/);
  assert.equal(status(p.ctx(root), { key: 'ORD-2' }).overlaps.length, 1);
  assert.deepEqual(status(p.ctx(root), { key: 'ORD-3' }).overlaps, []);
});

test('a file that one task renamed and the other changed is in both', async () => {
  p = await platform();
  const root = p.clone();
  fs.writeFileSync(path.join(root, 'old.txt'), 'a long enough text to be the same file\n');
  git(root, ['add', '-A']);
  git(root, ['commit', '-q', '-m', 'old']);
  git(root, ['push', '-q', p.remote, 'main']);
  p.state.tasks['ORD-1'] = open('ORD-1', branch(root, 'ORD-1', { 'old.txt': null, 'new.txt': 'a long enough text to be the same file\n' }));
  p.state.tasks['ORD-2'] = open('ORD-2', branch(root, 'ORD-2', { 'old.txt': 'changed\n' }));
  for (const task of ['ORD-1', 'ORD-2']) await reconcile(p.ctx(root), { task });
  assert.deepEqual(status(p.ctx(root)).overlaps, [{ tasks: ['ORD-1', 'ORD-2'], files: ['old.txt'] }]);
});

test('a commit that this clone has not is said, and is not taken for a task that touches nothing', async () => {
  const root = await recorded({ 'ORD-1': { 'same.txt': '1' }, 'ORD-2': { 'same.txt': '2' } });
  const other = p.clone();
  const r = status(p.ctx(other), { fetch: true });
  assert.deepEqual([r.overlaps, r.notCompared], [[], ['ORD-1', 'ORD-2']]);
  assert.match(renderStatus(r), /Not compared[^\n]*ORD-1, ORD-2/);
  assert.equal(status(p.ctx(root)).overlaps.length, 1);
});

test('a merged task is no open one', async () => {
  const root = await recorded({ 'ORD-1': { 'same.txt': '1' }, 'ORD-2': { 'same.txt': '2' } });
  p.state.tasks['ORD-2'].items.push({ state: 'cancelled', assignee: null, at: at(300), ref: 'item/ORD-2' });
  await reconcile(p.ctx(root), { task: 'ORD-2' });
  assert.deepEqual(status(p.ctx(root)).overlaps, []);
});

describe('the pairs', () => {
  test('three tasks on one file are three pairs, and the order never matters', () => {
    const list = ['c', 'a', 'b'].map((id) => ({ id, files: ['x', id] }));
    assert.deepEqual(overlapsOf(list).map((o) => o.tasks.join()), ['a,b', 'a,c', 'b,c']);
    assert.deepEqual(overlapsOf([...list].reverse()), overlapsOf(list));
    assert.deepEqual(overlapsOf([{ id: 'a', files: [] }, { id: 'b', files: [] }]), []);
  });
});
