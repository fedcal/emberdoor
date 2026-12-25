// The two files of the group beside the delivery file: the rules of its tasks, and which state of the tracker each step is.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { STATE_DIRS } from '../lib/names.mjs';
import { reconcile } from '../lib/reconcile.mjs';
import { readTenant } from '../lib/tenant.mjs';
import { joinMaps } from '../lib/state-map.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { cleanTemps, emberdoorJson, project, tenant } from './fixtures/project.mjs';
import { git, platform } from './fixtures/platform.mjs';
import { analysed } from './fixtures/analysis.mjs';
import { person, taskFacts } from './fixtures/history.mjs';

after(cleanTemps);
const RULES = { schema: 'task-rules.v1', members: [person('2001')], approvers: { analysis: [person('2002')] } };
const put = (dir, name, value, folder = '.emberdoor') => {
  fs.mkdirSync(path.join(dir, folder), { recursive: true });
  fs.writeFileSync(path.join(dir, folder, name), typeof value === 'string' ? value : JSON.stringify(value));
};
/** A new version of a file on the default branch. */
const commit = (p, name, value, folder) => {
  const work = path.join(path.dirname(p.remote), 'seed');
  if (value === null) fs.rmSync(path.join(work, folder ?? '.emberdoor', name), { recursive: true }); else put(work, name, value, folder);
  git(work, ['add', '-A']);
  git(work, ['commit', '-q', '-m', 'change']);
  git(work, ['push', '-q', p.remote, 'main']);
};

describe('the rules of the tasks', () => {
  const rulesOf = (value, ...more) => { const dir = project(tenant()); put(dir, 'tasks.json', value); more.forEach((v) => put(dir, 'tasks.json', v, STATE_DIRS[0])); return readTenant(dir, kernel).tenant.taskRules; };
  const NOBODY = { state: 'unreadable', members: [], approvers: [] };
  test('are read with the delivery file; absent is not the same as damaged', () => {
    assert.equal('taskRules' in readTenant(project(tenant()), kernel).tenant, false);
    assert.deepEqual(rulesOf(RULES), { state: 'read', members: [person('2001')], approvers: [person('2002')] });
    for (const wrong of ['', '{', '[]', '{}', { ...RULES, more: 1 }, { ...RULES, approvers: { analysis: [person('a-login')] } }]) assert.deepEqual(rulesOf(wrong), NOBODY, JSON.stringify(wrong));
  });
  test('two folders that say different things leave nobody', () => {
    assert.equal(rulesOf(RULES, RULES).state, 'read');
    assert.deepEqual(rulesOf(RULES, { ...RULES, members: [] }), NOBODY);
  });

  test('reconcile judges with the ones of the default branch, and a damaged file is exit 2', async () => {
    const p = await platform({ tasks: { 'ORD-142': analysed((f) => { f.branches.pop(); f.changes = []; f.tests = []; }) } });
    try {
      const root = p.clone();
      const look = async () => { const r = await reconcile(p.ctx(root), { task: 'ORD-142' }); return [r.exitCode, r.subjects[0]?.state, r.subjects[0]?.reason ?? r.reason]; };
      commit(p, 'tasks.json', '{');
      const [code, state, why] = await look();
      assert.deepEqual([code, state], [2, 'analysis_ready']);
      assert.match(why, /tasks\.json .*cannot be read, so nobody may approve/);
      commit(p, 'tasks.json', { ...RULES, approvers: { analysis: [] } });
      assert.match((await look())[2], /lists nobody/);
      commit(p, 'tasks.json', RULES);
      assert.deepEqual(await look(), [0, 'assigned', null]);
      commit(p, 'tasks.json', null);
      assert.deepEqual(await look(), [0, 'assigned', null], 'the old steps keep the rules that they were taken with');
    } finally { await p.close(); }
  });

  test('a folder with the name of the file is not an absent file', async () => {
    const p = await platform({ tasks: { 'ORD-142': analysed((f) => { for (const list of ['branches', 'changes', 'tests', 'analyses', 'approvals']) f[list] = []; }) } });
    const work = path.join(path.dirname(p.remote), 'seed');
    fs.mkdirSync(path.join(work, '.emberdoor', 'tasks.json'), { recursive: true });
    commit(p, 'tasks.json/keep', 'x');
    try {
      assert.deepEqual((await reconcile(p.ctx(p.clone()), { task: 'ORD-142' })).subjects.map((s) => [s.state, s.outcome]), [['planned', 'could-not-measure']]);
    } finally { await p.close(); }
  });
});

test('facts that do not speak of the analysis are not "there is none"', async () => {
  const p = await platform({ tasks: { 'ORD-142': taskFacts() } });
  try {
    commit(p, 'tasks.json', RULES);
    const r = await reconcile(p.ctx(p.clone()), { task: 'ORD-142' });
    assert.deepEqual([r.exitCode, r.subjects[0].state], [2, null]);
    assert.match(r.subjects[0].reason, /nobody read the analysis/);
  } finally { await p.close(); }
});

describe('a development branch in a run', () => {
  test('a change that does not say where it goes is not measured', async () => {
    const p = await platform({ tenant: tenant((t) => { t.schema = 'tenant.v2'; t.branches = { development: 'develop' }; }), tasks: { 'ORD-142': taskFacts() } });
    try {
      const r = await reconcile(p.ctx(p.clone()), { task: 'ORD-142' });
      assert.deepEqual([r.exitCode, r.subjects[0].state], [2, null]);
      assert.match(r.subjects[0].reason, /change\/318/);
    } finally { await p.close(); }
  });
});

describe('the two maps of the states', () => {
  const join = (tracker, stateMap) => joinMaps(tracker === null ? { state: 'absent' } : { state: 'read', text: typeof tracker === 'string' ? tracker : JSON.stringify(tracker) }, stateMap);
  test('without tracker.json, or with one that says nothing of the steps, the delivery file counts', () => {
    for (const none of [null, { provider: 'jira' }, { stateMap: { Doing: 'in-review' } }]) assert.deepEqual(join(none, { 'To Do': 'ready' }), { stateMap: { 'To Do': 'ready' }, differ: [], unreadable: false });
  });
  test('tracker.json counts', () => {
    const steps = { stepStates: { 'to-do': 'Open', 'in-analysis': 'Doing', 'in-development': 'Doing', merged: 'Review', done: 'Closed', stopped: 'Held', cancelled: 'Dropped' }, otherStates: { Later: 'to-do' } };
    assert.deepEqual(join(steps, undefined).stateMap, { Open: 'planned', Doing: 'in-progress', Review: 'in-progress', Closed: 'done', Held: 'blocked', Dropped: 'cancelled', Later: 'planned' });
  });
  test('a state that means an end and something else moves nothing', () => assert.deepEqual(join({ stepStates: { done: 'Closed', cancelled: 'Closed' } }).stateMap, {}));
  test('where both say the same, the word of the delivery file is the finer one; a state only it has stays', () => {
    assert.deepEqual(join({ stepStates: { 'to-do': 'Open' } }, { Open: 'ready', Held: 'blocked' }).stateMap, { Open: 'ready', Held: 'blocked' });
  });
  test('where they say different things, it is an error that names the states', () => {
    assert.deepEqual(join({ stepStates: { done: 'Closed' } }, { Closed: 'cancelled' }).differ, ['Closed']);
  });
  test('a file that cannot be read is not one that says nothing', () => {
    for (const bad of ['{', '[]', { stepStates: { nowhere: 'Open' } }, { stepStates: { done: '' } }, { otherStates: ['Open'] }]) assert.equal(join(bad, {}).unreadable, true, JSON.stringify(bad));
  });

  test('check exits 1 where they differ and 2 where tracker.json cannot be read', () => {
    const checked = (tracker) => { const dir = project(tenant()); put(dir, 'tracker.json', tracker); const r = emberdoorJson(dir, ['check']); return [r.status, r.data.problems.map((x) => [x.path, x.code])]; };
    assert.deepEqual(checked({ stepStates: { done: 'Done' } }), [0, []]);
    assert.deepEqual(checked({ stepStates: { done: 'To Do' } }), [1, [['tracker.stateMap', 'state-maps-differ']]]);
    assert.deepEqual(checked('{'), [2, [['', 'tracker-file-unreadable']]]);
  });

  test('reconcile refuses to choose, and an older commit with such a file is still read', async () => {
    const p = await platform({ tasks: { 'ORD-142': taskFacts() } });
    try {
      const root = p.clone();
      const look = async () => (await reconcile(p.ctx(root), { task: 'ORD-142' })).exitCode;
      assert.equal(await look(), 0);
      commit(p, 'tracker.json', { stepStates: { done: 'To Do' } });
      assert.equal(await look(), 1);
      commit(p, 'tracker.json', '{');
      assert.equal(await look(), 2);
      commit(p, 'tracker.json', null);
      assert.equal(await look(), 0);
    } finally { await p.close(); }
  });
});
