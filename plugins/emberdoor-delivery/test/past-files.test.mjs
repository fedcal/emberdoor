// M153 · each recorded step is judged with the delivery file of the commit it names, so a later change of
// the file never stops a record; and only a file that was reviewed on the default branch can judge.
import { test, describe, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { bytesOf, hashOf } from '../lib/advance.mjs';
import { reconcile } from '../lib/reconcile.mjs';
import { settle } from '../lib/settle.mjs';
import { RECORD_BRANCH } from '../lib/record-git.mjs';
import { STATE_DIRS } from '../lib/names.mjs';
import { pastFiles } from '../lib/past-files.mjs';
import { TENANT_FILE } from '../lib/tenant.mjs';
import { tenantIn } from '../lib/tenant-in-git.mjs';
import { cleanTemps, files, tempDir, tenant } from './fixtures/project.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { git, platform } from './fixtures/platform.mjs';
import { PASSING, at, person, releaseFacts } from './fixtures/history.mjs';

let p;
afterEach(async () => { await p?.close(); p = null; });
after(cleanTemps);

const manual = tenant((t) => { t.environments[1].approval = 'manual'; });
const platformHolds = tenant((t) => { t.environments[1].approval = 'platform'; });
const stated = releaseFacts((f) => { f.decisions[0].enforcement = 'stated'; });
/** The same, and an acceptance that the platform held the job for, after the file asked for it. */
const again = releaseFacts((f) => { f.decisions[0].enforcement = 'stated'; f.decisions.push({ ...f.decisions[0], enforcement: 'enforced', at: at(130), ref: 'approval/130' }); });
const given = (facts, steps, ...given2) => settle({ kind: 'release', id: 'r-7', facts, steps, seams: PASSING, ...files(...given2) });
const upTo = (steps, to) => steps.slice(0, steps.findIndex((s) => s.to === to) + 1);

describe('a change of the delivery file after steps were recorded', () => {
  const accepted = upTo(given(stated, [], manual).steps, 'accepted');

  test('stops nothing: the old steps are judged with the file they name, and the new ones with the new file', () => {
    const r = given(again, accepted, manual, platformHolds);
    assert.deepEqual([r.outcome, r.unconfirmed, r.steps.at(-1).to], ['ok', [], 'live'], `${r.reason}`);
    const commits = r.steps.map((s) => s.actor.tenantFileCommit[0]);
    assert.deepEqual(commits, ['1', '1', '1', '2', '2', '2', '2']);
    assert.deepEqual(given(again, r.steps, manual, platformHolds).added, []);
  });

  test('an acceptance that the new file does not take has to be given again, and the step that rests on it stays', () => {
    const r = given(stated, accepted, manual, platformHolds);
    assert.deepEqual([r.outcome, r.unconfirmed, r.added, r.steps.at(-1).to], ['ok', [], [], 'accepted'], `${r.reason}`);
  });

  test('of every kind: another kind of test, another approver, another name of an environment', () => {
    const changes = {
      'a kind of test less': (t) => { delete t.environments[1].functional; },
      'another approver': (t) => { t.environments[1].approvers = [person('7777')]; },
      'an environment renamed': (t) => { t.environments[1].id = 'staging'; },
      'no approvers': (t) => { delete t.environments[1].approvers; },
    };
    for (const [name, edit] of Object.entries(changes)) {
      const next = tenant((t) => { t.environments[1].approval = 'manual'; edit(t); });
      const r = given(stated, accepted, manual, next);
      assert.deepEqual([r.outcome, r.unconfirmed], ['ok', []], `${name}: ${r.reason}`);
    }
  });

  test('a new step does not profit from the old file', () => {
    const waiting = upTo(accepted, 'in_acceptance');
    const r = given(stated, waiting, manual, platformHolds);
    assert.deepEqual([r.outcome, r.steps.at(-1).to], ['ok', 'in_acceptance']);
  });

  test('a step that the file it names does not allow is refused', () => {
    const lie = accepted.map((s) => ({ ...s, actor: { ...s.actor, tenantFileCommit: '2'.repeat(40) } }));
    const chained = lie.reduce((out, s) => [...out, { ...s, previous: out.length ? hashOf(bytesOf(out.at(-1))) : null }], []);
    assert.equal(given(stated, chained, manual, platformHolds).outcome, 'refused');
  });

  test('a file older than the one of the step before is refused', () => {
    const steps = given(again, accepted, manual, platformHolds).steps;
    const back = steps.map((s, i) => (i === 4 ? { ...s, actor: { ...s.actor, tenantFileCommit: '1'.repeat(40) } } : s));
    const r = given(again, back, manual, platformHolds);
    assert.deepEqual([r.outcome, r.added], ['refused', []]);
    assert.match(r.reason, /older/);
  });

  test('a commit that cannot be read, or a step that names none, is could-not-measure and adds nothing', () => {
    for (const actor of [{ kind: 'engine', tenantFileCommit: '9'.repeat(40) }, { kind: 'engine' }]) {
      const steps = accepted.map((s, i) => (i === 1 ? { ...s, actor } : s));
      const r = given(stated, steps, manual, platformHolds);
      assert.deepEqual([r.outcome, r.added], ['could-not-measure', []], JSON.stringify(actor));
      assert.match(r.reason, /step 2\b/);
    }
  });

  test('a request that was used stays used after it left the file', () => {
    const steps = given(releaseFacts(), [], platformHolds).steps;
    const late = releaseFacts((f) => { f.decisions.push({ kind: 'rejected', environment: 'acceptance', enforcement: 'stated', by: person('1001'), at: at(110), ref: 'comment/110' }); });
    const asked = given(late, steps, platformHolds).canReconcile;
    const asking = { ...platformHolds, reconciliations: [{ subject: { kind: 'release', id: 'r-7' }, late: asked.late, upTo: asked.upTo, by: person('1002'), at: at(300), reason: 'It was written an hour late' }] };
    const used = given(late, steps, platformHolds, asking);
    assert.deepEqual([used.outcome, used.steps.at(-1).to], ['ok', 'rejected'], used.reason);
    const later = given(late, used.steps, platformHolds, asking, platformHolds);
    assert.deepEqual([later.outcome, later.added], ['ok', []], later.reason);
  });
});

describe('the state folder has one of two names, and both are looked for in git', () => {
  const [older, newer] = STATE_DIRS.slice(-2).map((dir) => `${dir}/delivery.json`);
  const good = Buffer.from(JSON.stringify(manual));
  const other = Buffer.from(JSON.stringify(platformHolds));
  const recordOf = (held) => ({ mainLine: () => ({ commits: Object.keys(held), complete: true }), fileAt: (commit, file) => held[commit][file] ?? null, hasPath: (commit, file) => Boolean(held[commit][file]) });
  const ask = (held) => tenantIn(recordOf({ a: held }), 'a', kernel);

  test('under either name, or the same under both, it is the file', () => {
    for (const held of [{ [older]: good }, { [newer]: good }, { [older]: good, [newer]: good }]) assert.deepEqual(ask(held).tenant, manual);
  });
  test('two that differ: nobody can say which one governs, so neither does', () => {
    const answer = ask({ [older]: good, [newer]: other });
    assert.deepEqual([answer.tenant, answer.why, answer.files], [null, 'two', [older, newer]]);
    const past = pastFiles({ record: recordOf({ a: { [older]: good, [newer]: other } }), head: 'a', kernel })('a');
    assert.deepEqual([past.status, /differ/.test(past.reason)], ['could-not-measure', true]);
  });
  test('one of them cannot be read, or git cannot say whether it is there: the other one does not govern alone', () => {
    for (const there of [true, null]) {
      const record = { ...recordOf({ a: { [newer]: good } }), hasPath: (commit, file) => (file === older ? there : file === newer) };
      assert.deepEqual([tenantIn(record, 'a', kernel).why, tenantIn(record, 'a', kernel).file], ['unreadable', older]);
      const past = pastFiles({ record, head: 'a', kernel })('a');
      assert.deepEqual([past.status, /^git could not read .* of commit a/.test(past.reason)], ['could-not-measure', true], past.reason);
    }
  });
  test('a project that moved its folder keeps the steps of before the move', () => {
    const fileOf = pastFiles({ record: recordOf({ b: { [newer]: other }, a: { [older]: good } }), head: 'b', kernel });
    assert.deepEqual([fileOf('a').status, fileOf('a').place, fileOf('a').tenant.environments[1].approval], ['ok', 1, 'manual']);
    assert.equal(fileOf('b').tenant.environments[1].approval, 'platform');
  });
  test('through the command: a second folder on the default branch that says something else ends the run with exit 2', async () => {
    p = await platform({ releases: { 'r-7': releaseFacts() } });
    const seed = path.join(path.dirname(p.remote), 'seed');
    fs.mkdirSync(path.join(seed, path.dirname(older)));
    fs.writeFileSync(path.join(seed, ...older.split('/')), good);
    git(seed, ['add', '-A']);
    git(seed, ['commit', '-q', '-m', 'planted']);
    git(seed, ['push', '-q', p.remote, 'main']);
    const r = await reconcile(p.ctx(p.clone()), { release: 'r-7' });
    assert.deepEqual([r.exitCode, r.subjects, /they differ/.test(r.reason)], [2, [], true], JSON.stringify(r));
    assert.deepEqual(p.record(), {});
  });
});

describe('through the command', () => {
  const release = { release: 'r-7' };
  const waiting = (f) => { f.decisions = []; };
  const work = () => path.join(path.dirname(p.remote), 'seed');
  /** Name another commit in the last recorded step, as whoever may rewrite the branch can: a clone made after that sees nothing of it. */
  function name(commit) {
    const dir = path.join(tempDir(), 'other');
    git(path.dirname(dir), ['clone', '-q', '-b', RECORD_BRANCH, p.remote, dir]);
    const folder = path.join(dir, 'releases', 'r-7');
    const last = path.join(folder, `${fs.readdirSync(folder).filter((f) => /^\d+\.json$/.test(f)).length}.json`);
    const step = JSON.parse(fs.readFileSync(last, 'utf8'));
    fs.writeFileSync(last, bytesOf({ ...step, actor: { ...step.actor, tenantFileCommit: commit } }));
    git(dir, ['checkout', '-q', '--orphan', 'again']);
    git(dir, ['commit', '-q', '-a', '-m', 'x']);
    git(dir, ['push', '-q', '--force', 'origin', `again:${RECORD_BRANCH}`]);
  }

  test('the file changes twice on the default branch, and the record goes on', async () => {
    p = await platform({ releases: { 'r-7': releaseFacts(waiting) } });
    const root = p.clone();
    assert.equal((await reconcile(p.ctx(root), release)).subjects[0].state, 'in_acceptance');
    p.changeTenant((t) => { delete t.environments[1].functional; });
    p.changeTenant((t) => { t.environments[1].approvers = [person('7777')]; });
    p.state.releases['r-7'] = releaseFacts();
    const r = await reconcile(p.ctx(root), release);
    assert.deepEqual([r.exitCode, r.subjects[0].state], [0, 'live'], JSON.stringify(r.subjects));
    assert.equal((await reconcile(p.ctx(root), release)).exitCode, 0);
  });

  test('a commit of another branch, one that came in by a merge, and one nobody has: exit 2, nothing added', async () => {
    p = await platform({ releases: { 'r-7': releaseFacts(waiting) } });
    await reconcile(p.ctx(p.clone()), release);
    // A more permissive file on a side branch, corrected before the branch was merged.
    git(work(), ['checkout', '-q', '-b', 'side']);
    const file = path.join(work(), ...TENANT_FILE.split('/'));
    const good = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, JSON.stringify(((t) => { t.environments[1].approvers = [person('9999')]; return t; })(JSON.parse(good))));
    git(work(), ['commit', '-q', '-a', '-m', 'permissive']);
    const permissive = git(work(), ['rev-parse', 'HEAD']);
    git(work(), ['push', '-q', p.remote, 'side']);
    const before = () => p.record();
    for (const [what, commit, merge] of [['another branch', permissive, false], ['by a merge', permissive, true], ['nobody has it', 'f'.repeat(40), false]]) {
      if (merge) {
        fs.writeFileSync(file, good);
        git(work(), ['commit', '-q', '-a', '-m', 'corrected']);
        git(work(), ['checkout', '-q', 'main']);
        git(work(), ['merge', '-q', '--no-ff', '-m', 'merge', 'side']);
        git(work(), ['push', '-q', p.remote, 'main']);
      }
      name(commit);
      const kept = before();
      const r = await reconcile(p.ctx(p.clone()), release);
      assert.deepEqual([r.exitCode, r.subjects[0].added], [2, []], `${what}: ${JSON.stringify(r.subjects)}`);
      assert.match(r.subjects[0].reason, /step 2 .*not one that the default branch went through/, what);
      assert.deepEqual(before(), kept, what);
    }
  });

  test('a clone that holds only the last commit says that it needs the history', async () => {
    p = await platform({ releases: { 'r-7': releaseFacts(waiting) } });
    await reconcile(p.ctx(p.clone()), release);
    p.changeTenant((t) => { t.environments[1].approvers = [person('7777')]; });
    const shallow = path.join(tempDir(), 'shallow');
    git(path.dirname(shallow), ['clone', '-q', '--depth', '1', pathToFileURL(p.remote).href, shallow]);
    const r = await reconcile(p.ctx(shallow), release);
    assert.deepEqual([r.exitCode, r.subjects[0].added], [2, []]);
    assert.match(r.subjects[0].reason, /whole history/);
  });
});
