// M156 · a hotfix starts from what runs in production and skips no approval: REQ-DELIV-048.
import { test, describe, beforeEach, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { evidence } from '../lib/evidence-command.mjs';
import { viewAt } from '../lib/facts.mjs';
import { hotfix } from '../lib/hotfix-command.mjs';
import { liveAt } from '../lib/hotfix.mjs';
import { cycle } from './fixtures/cycle.mjs';
import { at, digestsOf, releaseFacts, taskFacts } from './fixtures/history.mjs';
import { git } from './fixtures/platform.mjs';
import { cleanTemps } from './fixtures/project.mjs';
import { keepReceipt, receiptFor } from './fixtures/receipts.mjs';

const [FIX, R8] = ['ORD-150', digestsOf('r8')];
let c;
beforeEach(async () => { c = await cycle(); });
afterEach(async () => { await c?.close(); c = null; });
after(cleanTemps);

/** The same story, some minutes later. */
function later(value, minutes) {
  if (Array.isArray(value)) return value.map((v) => later(v, minutes));
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => {
    if (k === 'at') return [k, new Date(Date.parse(v) + minutes * 60_000).toISOString().replace('.000Z', 'Z')];
    return [k, k === 'ref' ? v.replace(/^(run|deployment|approval)\/(\d+)$/, (_, what, n) => `${what}/${Number(n) + minutes}`) : later(v, minutes)];
  }));
}
function commitIn(root, file, text) {
  fs.writeFileSync(path.join(root, file), text);
  git(root, ['add', '-A']);
  git(root, ['commit', '-q', '-m', file]);
  return git(root, ['rev-parse', 'HEAD']);
}
const treeOf = (commit) => git(c.root, ['rev-parse', `${commit}^{tree}`]);
/** Somebody else's work reaches the default branch after the release that runs. */
function mainMoves() {
  git(c.root, ['checkout', '-q', 'main']);
  const commit = commitIn(c.root, 'other.txt', 'half done\n');
  git(c.root, ['push', '-q', c.p.remote, 'main']);
  return commit;
}
const ask = (item = FIX) => hotfix(c.ctx({ now: () => Date.parse(at(600)) }), { key: item });

function releaseOf(id, commit, digests, items, minutes) {
  return later(releaseFacts((f) => {
    Object.assign(f, { id, commit, tree: treeOf(commit), digests, items, ref: `release/${id}`, previous: digestsOf('r7') });
    for (const x of [...f.deployments, ...f.observations, ...f.tests]) x.digests = digests;
  }), minutes);
}
/** The fix, committed on its branch, with a receipt, green tests and a release of its own. Nothing of it was in development. */
function release8({ branch = `hotfix/${FIX}`, start = c.main } = {}) {
  git(c.root, ['checkout', '-q', '-B', branch, start]);
  const commit = commitIn(c.root, 'order.txt', 'total, with tax\n');
  const tree = treeOf(commit);
  c.p.state.tasks[FIX] = later(taskFacts((f) => {
    const ran = (n, kind) => ({ kind, status: 'pass', ran: 12, skipped: 0, commit, tree, at: at(n), ref: `run/${1000 + n}` });
    Object.assign(f, { id: FIX, branches: [{ at: at(10), ref: `branch/${branch}` }], deployments: [], observations: [] });
    f.items.forEach((i) => { i.ref = `item/${FIX}`; });
    Object.assign(f.changes[0], { ref: 'change/330', heads: [{ commit, at: at(40) }], bases: [{ tree, at: at(20) }], merged: null });
    f.candidates = [{ commit, tree, digests: R8, at: at(50), ref: 'run/1050' }];
    f.tests = [ran(51, 'unit'), ran(52, 'one-build'), ran(55, 'end-to-end')];
  }), 200);
  keepReceipt(c.root, receiptFor(commit), 'fix');
  assert.equal(evidence(c.ctx({ now: () => Date.parse(at(253)) }), { commit }).exitCode, 0);
  const whole = releaseOf('r-8', commit, R8, [FIX], 200);
  const upTo = (minutes) => { c.p.state.releases['r-8'] = viewAt(whole, at(minutes)); };
  upTo(345);
  return { commit, upTo };
}
/** Without writing: a step that is recorded and then contradicted is another refusal than the one looked for here. */
const promote = () => c.promote({ release: 'r-8', 'read-only': true });
const checkOf = (r, id) => r.promotion.checks.find((x) => x.id === id);

describe('the command', () => {
  test('makes the branch on the commit that runs in production, not on the default branch, and changes no file', async () => {
    await c.reconcile({ release: 'r-7' });
    const newer = mainMoves();
    const r = await ask();
    assert.deepEqual([r.exitCode, r.verdict, r.release, r.commit], [0, 'created', 'r-7', c.main], r.reason);
    assert.equal(git(c.root, ['rev-parse', `hotfix/${FIX}`]), c.main);
    assert.notEqual(newer, c.main);
    assert.equal(git(c.root, ['branch', '--show-current']), 'main');
    assert.equal((await ask()).verdict, 'there');
  });
  test('refuses when nothing runs there, when the branch is elsewhere, and when production is halted', async () => {
    assert.equal((await ask()).exitCode, 1, 'the record knows of no release yet');
    await c.reconcile({ release: 'r-7' });
    const newer = mainMoves();
    git(c.root, ['branch', `hotfix/${FIX}`, newer]);
    assert.match((await ask()).reason, /another commit/);
    c.p.state.environments.production = { id: 'production', runs: [{ job: 'deployment', ended: 'bad', onMain: true, commit: c.main, by: null, before: digestsOf('r6'), asked: digestsOf('r7'), after: null, at: at(190), ref: 'run/1190' }] };
    const halted = await ask('ORD-151');
    assert.deepEqual([halted.exitCode, /halted/.test(halted.reason)], [1, true], halted.reason);
  });
  test('says that it could not measure when the platform does not show the release there', async () => {
    await c.reconcile({ release: 'r-7' });
    c.p.state.releases['r-7'] = { raw: { status: 500, json: {} } };
    assert.equal((await ask()).exitCode, 2);
    assert.equal(git(c.root, ['branch', '--list', 'hotfix/*']), '');
  });
});

describe('a hotfix on its way to production', () => {
  beforeEach(async () => { await c.reconcile({ release: 'r-7' }); mainMoves(); });
  test('skips development, and the answer says so', async () => {
    release8();
    const r = await promote();
    assert.equal(r.exitCode, 0, JSON.stringify(r.promotion?.checks.filter((x) => x.status !== 'pass') ?? r.reason));
    assert.match(checkOf(r, 'development').reason, /skipped: a hotfix that starts from the commit of r-7/);
  });
  test('and the record says it too, with the running release, and gives the same answer again', async () => {
    const { upTo } = release8();
    await c.reconcile({ release: 'r-8' });
    const step = Object.entries(c.p.record()).filter(([f]) => f.startsWith('releases/r-8/')).map(([, t]) => JSON.parse(t)).find((s) => s.to === 'awaiting_approval');
    assert.deepEqual(step.evidence.filter((e) => e.kind === 'skipped'), [{ kind: 'skipped', ref: 'release/r-7', status: 'hotfix', environment: 'development' }]);
    upTo(400);
    // Asked for the task alone, the release is judged on the way: it needs the running one all the same.
    for (const asked of [{ release: 'r-8' }, { task: FIX }, { task: 'ORD-142' }, {}]) {
      const r = await c.reconcile(asked);
      assert.equal(r.exitCode, 0, `${JSON.stringify(asked)}: ${r.subjects.map((s) => `${s.id} ${s.reason}`).join('; ')}`);
    }
  });
  test('skips nothing else: receipt, CI tests, acceptance and approval are still needed', async () => {
    const { upTo } = release8();
    upTo(330);
    assert.equal((await promote()).exitCode, 2, 'nobody approved');
    upTo(315);
    assert.equal(checkOf(await promote(), 'accepted:acceptance').status, 'could-not-measure');
    upTo(345);
    const { tests } = c.p.state.tasks[FIX];
    c.p.state.tasks[FIX].tests = tests.filter((t) => t.kind !== 'unit');
    assert.equal((await promote()).exitCode, 1);
    c.p.state.tasks[FIX].tests = tests;
    c.p.state.tasks[FIX].candidates = [];
    assert.equal(checkOf(await promote(), `receipt:${FIX}`).status, 'fail');
  });
  test('a branch cut from the default branch brings unreleased work: refused, and the commit is named', async () => {
    const newer = git(c.root, ['rev-parse', 'main']);
    release8({ start: newer });
    const r = await promote();
    const said = checkOf(r, 'development');
    assert.deepEqual([r.exitCode, said.status], [1, 'fail']);
    assert.ok(said.reason.includes(newer.slice(0, 12)), said.reason);
  });
  test('work of another branch that was merged into it, and never into the default branch, is refused and named too', async () => {
    git(c.root, ['checkout', '-q', '-b', 'feature/other', c.main]);
    const other = commitIn(c.root, 'other-item.txt', 'never tested\n');
    git(c.root, ['checkout', '-q', '-b', 'joined', c.main]);
    git(c.root, ['merge', '-q', '--no-ff', '-m', 'bring it along', other]);
    release8({ start: git(c.root, ['rev-parse', 'HEAD']) });
    const said = checkOf(await promote(), 'development');
    assert.equal(said.status, 'fail');
    assert.ok(said.reason.includes(other.slice(0, 12)), said.reason);
  });
  describe('nothing that is on another branch comes along, by its id or by its content', () => {
    /** A branch of somebody else with one commit, from the running one. */
    const other = (name = 'feature/other', files = ['other-item.txt']) => {
      git(c.root, ['checkout', '-q', '-b', name, c.main]);
      return files.map((f) => commitIn(c.root, f, `never tested, ${f}\n`));
    };
    const refusedFor = async (commits, name = 'feature/other') => {
      const said = checkOf(await promote(), 'development');
      assert.equal(said.status, 'fail', said.reason);
      for (const commit of [commits].flat()) assert.ok(said.reason.includes(commit.slice(0, 12)), said.reason);
      assert.ok(said.reason.includes(name), said.reason);
    };
    test('a fast-forward of the other branch', async () => {
      const commits = other('feature/other', ['one.txt', 'two.txt']);
      release8({ start: commits.at(-1) });
      await refusedFor(commits);
    });
    test('a cherry-pick of a commit of the default branch', async () => {
      git(c.root, ['checkout', '-q', '-b', 'copy', c.main]);
      git(c.root, ['cherry-pick', '-x', 'main']);
      const copy = git(c.root, ['rev-parse', 'HEAD']);
      git(c.root, ['checkout', '-q', '--detach']);
      git(c.root, ['branch', '-q', '-D', 'copy']);
      release8({ start: copy });
      await refusedFor(copy, 'the default branch');
    });
    test('a whole other branch squashed into one commit', async () => {
      other('feature/other', ['one.txt', 'two.txt']);
      git(c.root, ['checkout', '-q', '--detach', c.main]);
      git(c.root, ['merge', '-q', '--squash', 'feature/other']);
      git(c.root, ['commit', '-q', '-m', 'all of it']);
      const squashed = git(c.root, ['rev-parse', 'HEAD']);
      release8({ start: squashed });
      await refusedFor(squashed);
    });
    test('a branch that only the remote has', async () => {
      const [commit] = other();
      git(c.root, ['update-ref', 'refs/remotes/origin/feature/other', commit]);
      git(c.root, ['checkout', '-q', '--detach', commit]);
      git(c.root, ['branch', '-q', '-D', 'feature/other']);
      release8({ start: commit });
      await refusedFor(commit);
    });
    test('but its own branch, the one of the release and the ones that grew out of it are no other work', async () => {
      other();
      const { commit } = release8();
      git(c.root, ['branch', 'release/r-8', commit]);
      git(c.root, ['update-ref', `refs/remotes/origin/hotfix/${FIX}`, commit]);
      git(c.root, ['checkout', '-q', '-b', 'later', commit]);
      commitIn(c.root, 'later.txt', 'after the fix\n');
      const r = await promote();
      assert.equal(r.exitCode, 0, r.reason);
    });
    test('and a hotfix that was merged, squashed or copied after it was recorded keeps its steps', async () => {
      const { commit, upTo } = release8();
      await c.reconcile({ release: 'r-8' });
      upTo(400);
      git(c.root, ['checkout', '-q', '-b', 'backport', c.main]);
      git(c.root, ['cherry-pick', commit]);
      git(c.root, ['checkout', '-q', 'main']);
      git(c.root, ['merge', '-q', '--squash', commit]);
      git(c.root, ['commit', '-q', '-m', 'bring the fix']);
      git(c.root, ['push', '-q', c.p.remote, 'main']);
      const r = await c.reconcile({ release: 'r-8' });
      assert.equal(r.exitCode, 0, r.subjects.map((x) => x.reason).join('; '));
      assert.equal(r.subjects.find((x) => x.id === 'r-8').state, 'live');
    });
  });
  test('a name alone skips nothing: another branch, another start or a commit of the default branch goes through development', async () => {
    const start = git(c.root, ['rev-parse', `${c.main}~1`]);
    for (const other of [{ branch: `feature/${FIX}` }, { start }]) {
      release8(other);
      const r = await promote();
      assert.notEqual(r.exitCode, 0, JSON.stringify(other));
      assert.equal(checkOf(r, 'tests:development').status, 'could-not-measure');
    }
  });
});

describe('the next normal release', () => {
  /** The hotfix is live; `next` is the release that comes after it. */
  async function after8(commit) {
    c.p.state.releases['r-9'] = viewAt(releaseOf('r-9', commit, digestsOf('r9'), ['ORD-142'], 400), at(545));
    const r = await c.promote({ release: 'r-9', 'read-only': true });
    return checkOf(r, `hotfix:${FIX}`);
  }
  test('is refused until the change of the hotfix is in it', async () => {
    await c.reconcile({ release: 'r-7' });
    const newer = mainMoves();
    const { commit, upTo } = release8();
    upTo(400);
    const live = await c.reconcile({ release: 'r-8' });
    assert.equal(live.subjects.find((s) => s.id === 'r-8').state, 'live', live.reason);

    const without = await after8(newer);
    assert.deepEqual([without.status, /never merged/.test(without.reason)], ['fail', true]);

    git(c.root, ['checkout', '-q', 'main']);
    git(c.root, ['merge', '-q', '--no-ff', '-m', 'bring the fix', commit]);
    git(c.root, ['push', '-q', c.p.remote, 'main']);
    const merged = git(c.root, ['rev-parse', 'HEAD']);
    c.p.state.tasks[FIX].changes[0].merged = { commit: merged, at: at(410) };
    assert.equal((await after8(newer)).status, 'fail', 'merged, and this release was cut from before');
    assert.equal((await after8(merged)).status, 'pass');

    git(c.root, ['revert', '--no-edit', '-m', '1', merged]);
    git(c.root, ['push', '-q', c.p.remote, 'main']);
    assert.notEqual((await after8(git(c.root, ['rev-parse', 'HEAD']))).status, 'pass', 'taken back');
  });
});

test('which release ran at a moment: the last that went live, and not one that was rolled back', () => {
  const step = (to, n) => ({ to, at: at(n), actor: { kind: 'engine' }, cause: { kind: 'test' }, evidence: [] });
  const all = new Map([['r-1', [step('live', 1)]], ['r-2', [step('live', 5), step('rolled_back', 9)]], ['r-3', [step('live', 20)]]]);
  assert.deepEqual([liveAt(all, at(0)), liveAt(all, at(6)), liveAt(all, at(10)), liveAt(all, at(30)), liveAt(all, at(30), 'r-3')], [null, 'r-2', 'r-1', 'r-3', 'r-1']);
});
