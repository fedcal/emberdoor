// M153 · the record is read again and never believed: every recorded step has to be what the platforms
// give, in all it says (REQ-DELIV-012, -040), and what decides comes from the default branch (-008).
import { test, describe, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { bytesOf, hashOf } from '../lib/advance.mjs';
import { evidence } from '../lib/evidence-command.mjs';
import { placeOfEvidence, problemInEvidence, reduce } from '../lib/receipt-evidence.mjs';
import { reconcile } from '../lib/reconcile.mjs';
import { settle } from '../lib/settle.mjs';
import { verifyLedger } from '../lib/verify-ledger.mjs';
import { RECORD_BRANCH } from '../lib/record-git.mjs';
import { TENANT_FILE } from '../lib/tenant.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { cleanTemps, files, tempDir, tenant as example } from './fixtures/project.mjs';
import { git, platform } from './fixtures/platform.mjs';
import { PRIVATE, keepReceipt, receiptFor } from './fixtures/receipts.mjs';
import { PASSING, at, digestsOf, person, releaseFacts, sha, taskFacts } from './fixtures/history.mjs';

let p;
afterEach(async () => { await p?.close(); p = null; });
after(cleanTemps);

const tenant = example();
const about = { release: 'r-7', task: 'ORD-142' };
const given = (kind, facts, steps, t = tenant) => settle({ kind, id: about[kind], facts, steps, seams: PASSING, ...files(t) });
/** The steps again with the hash of each one before, as whoever forges one would write them. */
const chained = (steps) => steps.reduce((out, s) => [...out, { ...s, previous: out.length ? hashOf(bytesOf(out.at(-1))) : null }], []);
/** The recorded steps with one of them changed, and the chain made right again. */
const forge = (steps, to, edit) => chained(steps.map((s) => { if (s.to !== to) return s; const copy = structuredClone(s); edit(copy); return copy; }));

describe('a true step with something false in it', () => {
  const facts = releaseFacts();
  const upTo = (to) => { const all = given('release', facts, []).steps; return all.slice(0, all.findIndex((s) => s.to === to) + 1); };
  const entry = (s, kind) => s.evidence.find((e) => e.kind === kind);
  const cases = {
    'another account': ['accepted', (s) => { entry(s, 'decision').account = person('9999'); }],
    'enforced where it was only stated': ['accepted', (s) => { entry(s, 'decision').enforcement = 'stated'; }],
    'another verdict of a test': ['in_acceptance', (s) => { entry(s, 'test').status = 'fail'; }],
    'other digests': ['in_acceptance', (s) => { entry(s, 'observation').digests = digestsOf('other'); }],
    'another environment': ['in_acceptance', (s) => { entry(s, 'test').environment = 'production'; }],
    'another commit': ['cut', (s) => { entry(s, 'release').commit = sha('other'); }],
    'an item that the release does not carry': ['cut', (s) => { s.evidence.push({ kind: 'item', ref: 'item/ORD-999' }); }],
    'one entry left out': ['in_acceptance', (s) => { s.evidence.pop(); }],
    'another time': ['accepted', (s) => { s.at = at(121); }],
  };
  for (const [name, [to, edit]] of Object.entries(cases)) {
    test(`${name} is refused, with the number of the step, also when the last state is right`, () => {
      const recorded = forge(upTo('accepted'), to, edit);
      const r = given('release', facts, recorded);
      const seq = recorded.find((s) => s.to === to).seq;
      assert.deepEqual([r.outcome, r.added, r.unconfirmed], ['refused', [], [seq]]);
      assert.match(r.reason, new RegExp(`step ${seq}\\b`));
    });
  }

  test('a false number of the assignment of a task', () => {
    const task = given('task', taskFacts(), []).steps;
    const r = given('task', taskFacts(), forge(task, 'in_verification', (s) => { s.assignment = 5; }));
    assert.deepEqual([r.outcome, r.added], ['refused', []]);
  });

  test('an entry of a kind that no platform gives', () => {
    const r = given('release', facts, forge(upTo('accepted'), 'accepted', (s) => { s.evidence.push({ kind: 'statement', ref: 'statement/run/1105', status: 'stated', account: person('1002') }); }));
    assert.deepEqual([r.outcome, r.unconfirmed], ['refused', [3]]);
  });

  test('false steps in the middle, for an approval that does not exist, when both ways end in one state', () => {
    const fake = (s) => { s.cause.ref = 'approval/424242'; entry(s, 'decision').ref = 'approval/424242'; };
    const recorded = forge(forge(upTo('verifying'), 'accepted', fake), 'deploying', fake);
    const r = given('release', facts, recorded);
    assert.deepEqual([r.outcome, r.added, r.unconfirmed], ['refused', [], [3, 5]]);
  });

  test('an untouched record goes on, and says again what is new', () => {
    const r = given('release', facts, upTo('accepted'));
    assert.deepEqual([r.outcome, r.unconfirmed, r.steps.at(-1).to], ['ok', [], 'live']);
  });
});

describe('a fact that the platform deleted', () => {
  const first = taskFacts().tests[0].ref;
  const less = taskFacts((f) => { f.tests.shift(); });
  const recorded = given('task', taskFacts(), []).steps;

  test('is could-not-measure and never ok, also when the last state is right', () => {
    const r = given('task', less, recorded);
    assert.deepEqual([r.outcome, r.added], ['could-not-measure', []]);
    assert.match(r.reason, new RegExp(first));
  });

  test('no word in the delivery file makes up for it: the file has no place for one', () => {
    for (const version of ['tenant.v1', 'tenant.v2']) {
      const { schema, dir } = kernel.loadSchema(version);
      const wrong = kernel.validate(schema, { ...tenant, schema: version, statements: [] }, { schemaDir: dir });
      assert.match(wrong.join(), /unexpected property "statements"/);
    }
    const step = recorded.find((s) => s.evidence.some((e) => e.ref === first));
    const t = { ...tenant, statements: [{ subject: { kind: 'task', id: 'ORD-142' }, refs: [first], upTo: hashOf(bytesOf(step)), by: person('1002'), at: at(200), reason: 'deleted by the platform' }] };
    assert.deepEqual([given('task', less, recorded, t).outcome, given('task', less, recorded, t).added], ['could-not-measure', []]);
  });

  test('new tests do not bring back a red run that is gone, nor the pass from before it', () => {
    const unit = (n, status) => ({ ...taskFacts().tests[1], status, at: at(n), ref: `run/${1000 + n}` });
    const base = (f) => { f.changes[0].merged = null; f.candidates[0].at = at(54); };
    const gone = given('task', taskFacts((f) => { base(f); f.tests.push(unit(53, 'fail')); }), []).steps;
    assert.deepEqual([gone.at(-1).to, gone.at(-1).cause.ref], ['in_development', 'run/1053']);
    for (const more of [[], [unit(95, 'pass')]]) {
      const r = given('task', taskFacts((f) => { base(f); f.tests.push(...more); }), gone);
      assert.deepEqual([r.outcome, r.added], ['could-not-measure', []], `${more.length} new`);
    }
  });

  test('a step that also says something false of a fact that is still there is refused', () => {
    const open = (f) => { f.changes[0].merged = null; };
    const facts = taskFacts((f) => { open(f); f.tests.splice(2, 1); });
    const forged = forge(given('task', taskFacts(open), []).steps, 'dev_queued', (s) => { s.evidence.find((e) => e.kind === 'candidate').digests = digestsOf('other'); });
    const r = given('task', facts, forged);
    assert.deepEqual([r.outcome, r.added], ['refused', []]);
  });
});

describe('through the command', () => {
  const release = { release: 'r-7' };
  /** Write one step of the record again and push it, as whoever may write to the repository can. */
  function rewrite(edit, { force = false } = {}) {
    const dir = path.join(tempDir(), 'other');
    git(path.dirname(dir), ['clone', '-q', '-b', RECORD_BRANCH, p.remote, dir]);
    edit(dir);
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-q', ...(force ? ['--amend'] : []), '-m', 'x']);
    git(dir, ['push', '-q', ...(force ? ['--force'] : []), 'origin', RECORD_BRANCH]);
  }

  test('an acceptance that somebody wrote first, with another account, stops the run', async () => {
    p = await platform({ releases: { 'r-7': releaseFacts((f) => { f.decisions = []; }) } });
    const root = p.clone();
    assert.equal((await reconcile(p.ctx(root), release)).subjects[0].state, 'in_acceptance');
    const facts = releaseFacts();
    const forged = forge(given('release', facts, []).steps, 'accepted', (s) => { s.evidence[0].account = person('9999'); })[2];
    rewrite((dir) => {
      const folder = path.join(dir, 'releases', 'r-7');
      fs.writeFileSync(path.join(folder, '3.json'), bytesOf({ ...forged, previous: hashOf(fs.readFileSync(path.join(folder, '2.json'))), actor: { kind: 'engine', tenantFileCommit: git(p.remote, ['rev-parse', 'main']) } }));
    });
    p.state.releases['r-7'] = facts;
    assert.equal(verifyLedger(p.ctx(root), { fetch: true }).exitCode, 0, 'the form alone does not show it');
    const before = p.record();
    const r = await reconcile(p.ctx(root), release);
    assert.deepEqual([r.exitCode, r.subjects[0].unconfirmed], [1, [3]], JSON.stringify(r.subjects));
    assert.deepEqual(p.record(), before);
  });

  test('the delivery file of the default branch decides, not a more permissive one in this clone', async () => {
    p = await platform({ releases: { 'r-7': releaseFacts((f) => { f.decisions[0].enforcement = 'stated'; }) } });
    const root = p.clone();
    const file = path.join(root, ...TENANT_FILE.split('/'));
    const own = JSON.parse(fs.readFileSync(file, 'utf8'));
    own.environments[1].approval = 'manual';
    fs.writeFileSync(file, JSON.stringify(own));
    assert.equal((await reconcile(p.ctx(root), release)).subjects[0].state, 'in_acceptance', 'not committed');
    git(root, ['commit', '-q', '-a', '-m', 'mine']);
    assert.equal((await reconcile(p.ctx(root), release)).subjects[0].state, 'in_acceptance', 'committed here only');
    // The same change on the default branch does decide: that is where it was reviewed.
    p.changeTenant((t) => { t.environments[1].approval = 'manual'; });
    assert.equal((await reconcile(p.ctx(root), release)).subjects[0].state, 'live');
  });

  test('a task that was merged after main had moved is given again at every later look', async () => {
    // Nothing is deployed to development yet, main moves at 66, and the merge at 80 makes the candidate count again.
    p = await platform({ tasks: { 'ORD-142': taskFacts((f) => {
      f.changes[0].bases.push({ tree: sha('tree-three'), at: at(66) });
      Object.assign(f, { deployments: [], observations: [], tests: f.tests.filter((t) => !t.environment) });
    }) } });
    const root = p.clone();
    const looks = [];
    for (let i = 0; i < 4; i += 1) {
      const r = await reconcile(p.ctx(root), { task: 'ORD-142' });
      looks.push([r.exitCode, r.subjects[0].state, r.subjects[0].added.length]);
    }
    assert.deepEqual(looks, [[0, 'dev_queued', looks[0][2]], ...Array(3).fill([0, 'dev_queued', 0])]);
  });

  test('a rewritten branch is refused by every later look, not only by the first', async () => {
    p = await platform({ releases: { 'r-7': releaseFacts() } });
    const root = p.clone();
    assert.equal((await reconcile(p.ctx(root), release)).exitCode, 0);
    const { tip } = verifyLedger(p.ctx(root)).record;
    rewrite((dir) => fs.rmSync(path.join(dir, 'releases', 'r-7', '7.json')), { force: true });
    const before = p.record();
    for (const look of [1, 2, 3]) {
      assert.equal(verifyLedger(p.ctx(root), { fetch: true }).exitCode, 1, `look ${look}`);
      assert.equal((await reconcile(p.ctx(root), release)).exitCode, 1, `run ${look}`);
      assert.equal(verifyLedger(p.ctx(root)).record.tip, tip, 'the last tip this clone believed is kept');
    }
    assert.deepEqual(p.record(), before);
  });
});

// M154 · the published receipt: REQ-DELIV-035.
describe('the receipt that is published', () => {
  const headOf = (root) => git(root, ['rev-parse', 'HEAD']);
  const publish = (root, options) => evidence(p.ctx(root), options);
  const inRecord = () => Object.entries(p.record()).filter(([f]) => f.startsWith('evidence/'));

  test('holds no path, no user name, no argument and no session, and says what the hook proved', async () => {
    p = await platform();
    const root = p.clone();
    const commit = headOf(root);
    keepReceipt(root, receiptFor(commit));
    const r = publish(root);
    assert.equal(r.exitCode, 0, r.reason);
    const [[file, text], ...more] = inRecord();
    assert.deepEqual([file, more], [`evidence/${commit}/receipt.json`, []]);
    for (const secret of PRIVATE) assert.ok(!text.includes(secret), secret);
    assert.doesNotMatch(text, /[/\\]|mvn|cd |Run by/, 'nothing that looks like a path or a command line');
    const entry = JSON.parse(text);
    assert.deepEqual(entry.commands, [{ kind: 'test', runner: 'junit', result: 'pass', afterLastEdit: true }]);
    assert.deepEqual([entry.commit, entry.tree, entry.state, entry.uncommittedFiles], [commit, git(root, ['rev-parse', 'HEAD^{tree}']), 'verified', 0]);
    for (const secret of PRIVATE) assert.ok(!JSON.stringify(r).includes(secret), 'nor in the answer of the command');
    assert.equal(verifyLedger(p.ctx(root), { fetch: true }).exitCode, 0, 'and the record is intact with it');
  });

  test('what a hostile receipt writes in a name is left out', () => {
    const r = receiptFor('a'.repeat(40), (x) => {
      x.commands[0].runner = '/opt/tools/mvn';
      x.acceptance = { requirement: '/Users/mario.rossi/req', met: ['AC-1', 'mario.rossi'], unmet: [], unverified: [] };
    });
    const entry = reduce(r, { tenant: 'orders', commit: 'a'.repeat(40), tree: 'b'.repeat(40), publishedAt: at(50) });
    assert.equal(entry.commands[0].runner, null);
    assert.deepEqual(entry.acceptance, { met: ['AC-1'], unmet: [], unverified: [] });
    assert.doesNotMatch(JSON.stringify(entry), /mario|Users|opt/);
  });

  test('one that would open nothing is not published, and the reason is said', async () => {
    p = await platform();
    const root = p.clone();
    const commit = headOf(root);
    const cases = {
      'another commit': (r) => { r.git.commit = sha('other'); },
      'uncommitted files': (r) => { r.git.changedFiles = ['src/a.js']; },
      'only completed': (r) => { r.state = 'completed'; },
      'not verified': (r) => { r.state = 'not-verified'; },
      'verified, with no command that proves it': (r) => { r.commands = []; },
      'no commit at all': (r) => { r.git.commit = null; },
    };
    for (const [name, edit] of Object.entries(cases)) {
      keepReceipt(root, receiptFor(commit, edit));
      const r = publish(root);
      assert.deepEqual([r.exitCode, r.verdict], [1, 'refused'], name);
    }
    assert.deepEqual(inRecord(), []);
    assert.equal(publish(root, { commit: 'HEAD~9' }).exitCode, 2);
  });

  test('twice is once, and the newest one that counts is taken', async () => {
    p = await platform();
    const root = p.clone();
    const commit = headOf(root);
    keepReceipt(root, receiptFor(commit), 'old');
    keepReceipt(root, receiptFor(commit, (r) => { r.createdAt = '2026-12-01T09:45:00.000Z'; }), 'new');
    keepReceipt(root, receiptFor(commit, (r) => { r.createdAt = '2026-12-01T10:45:00.000Z'; r.git.changedFiles = ['x']; }), 'newest');
    assert.equal(publish(root).receipt.at, '2026-12-01T09:45:00Z');
    const { tip } = verifyLedger(p.ctx(root)).record;
    assert.equal(publish(root).exitCode, 0);
    assert.equal(verifyLedger(p.ctx(root), { fetch: true }).record.tip, tip);
  });

  test('a file in its place that is not one is a problem of the record', async () => {
    p = await platform();
    const root = p.clone();
    const commit = headOf(root);
    keepReceipt(root, receiptFor(commit));
    publish(root);
    const [[file, text]] = inRecord();
    const good = JSON.parse(text);
    const place = placeOfEvidence(file);
    assert.equal(problemInEvidence(good, place, { tenant: 'orders' }), null);
    for (const edit of [(e) => { e.command = 'mvn test'; }, (e) => { e.tenant = 'other'; }, (e) => { e.commit = sha('x'); }, (e) => { e.commands[0].runner = 'mvn -Dx'; }, (e) => { e.uncommittedFiles = -1; }, (e) => { e.at = 'today'; }]) {
      const bad = structuredClone(good);
      edit(bad);
      assert.ok(problemInEvidence(bad, place, { tenant: 'orders' }));
    }
    assert.equal(placeOfEvidence('evidence/../receipt.json'), null);
  });
});
