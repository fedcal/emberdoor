// M153 · the entry of a confirmation names a person, and nothing in it proves who wrote it: an agent that may write to the
// default branch could. So it counts only while the platform is seen to ask a listed person for a yes to every change of the file.
import { describe, test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { check } from '../lib/check.mjs';
import { reconcile } from '../lib/reconcile.mjs';
import { renderReconcile, renderStatus } from '../lib/render.mjs';
import { status } from '../lib/status.mjs';
import { verifyLedger } from '../lib/verify-ledger.mjs';
import { cleanTemps, emberdoorJson, project, tempDir, tenant } from './fixtures/project.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { adapterFor, git, platform } from './fixtures/platform.mjs';
import { person } from './fixtures/history.mjs';
import { beginningsOf } from './fixtures/beginnings.mjs';
import { look } from './fixtures/newer-release.mjs';
import { APPROVER, RED, say, storyOn } from './fixtures/confirmed.mjs';

const taskIn = (report) => report.subjects.find((s) => s.kind === 'task');
const ENFORCED = { required: true, reviewers: [APPROVER], bypass: false };

let p;
let root;
let s;
let from;
before(async () => { p = await platform(); root = p.clone(); from = beginningsOf(p, root); });
after(async () => { await p.close(); cleanTemps(); });
/** Each test has the story to itself: it is copied back for it (fixtures/beginnings.mjs). */
const story = () => from.key('story', () => {
  say(p);
  const made = storyOn(p, 1);
  git(root, ['fetch', '-q', 'origin']);
  return made;
});
beforeEach(async () => {
  p.state.review = undefined;
  s = await story();
});
const ask = (ctx = p.ctx(root)) => look({ ...p, ctx: () => ctx }, root, { task: s.id, facts: s.facts });
/** The first release went wrong, and git cannot tell whether the newer one holds the change. */
const doubtful = () => from.key('doubtful', async () => {
  await story();
  await look(p, root, s.first());
  await look(p, root, s.first(RED));
  await look(p, root, s.newer(2, s.commits.rewritten));
});
const conclusions = () => [...new Set(Object.values(p.state.checks).map((c) => c.conclusion))];

/** What the platform answers about the rule, and why the words then count for nothing. */
const NOT_SEEN = /could not be seen/;
const NOT_ENFORCED = /does not ask/;
const TABLE = {
  'no rule': [{ ...ENFORCED, required: false }, 'review-not-enforced', NOT_ENFORCED],
  'a rule that somebody may go around': [{ ...ENFORCED, bypass: true }, 'review-not-enforced', NOT_ENFORCED],
  'a rule that names nobody': [{ ...ENFORCED, reviewers: [] }, 'review-not-enforced', NOT_ENFORCED],
  'one of the reviewers is not an approver of production': [{ ...ENFORCED, reviewers: [APPROVER, person('7777')] }, 'review-not-enforced', NOT_ENFORCED],
  'a reviewer with the same number on another platform': [{ ...ENFORCED, reviewers: [person('1002', 'gitlab')] }, 'review-not-enforced', NOT_ENFORCED],
  'the platform does not say whether somebody may go around it': [{ ...ENFORCED, bypass: null }, 'review-not-seen', NOT_SEEN],
  'the platform does not say who the reviewers are': [{ required: true, bypass: false }, 'review-not-seen', NOT_SEEN],
  'an account without a number': [{ ...ENFORCED, reviewers: [{ provider: 'github' }] }, 'review-not-seen', NOT_SEEN],
  'a word where yes or no belongs': [{ ...ENFORCED, required: 'yes' }, 'review-not-seen', NOT_SEEN],
  'an empty answer': [{}, 'review-not-seen', NOT_SEEN],
  'no answer': [{ raw: { status: 403, json: {} } }, 'review-not-seen', NOT_SEEN],
  'the platform does not know the rule': [{ raw: { status: 404, json: {} } }, 'review-not-seen', NOT_SEEN],
};

describe('a confirmation, and the review of the file that holds it', () => {
  test('a listed person has to say yes to every change of the file: it counts', async () => {
    await doubtful();
    say(p, s.entry());
    p.state.review = ENFORCED;
    const r = await ask();
    assert.deepEqual([r.exitCode, taskIn(r).state, taskIn(r).confirmed?.by, conclusions()], [0, 'delivered', APPROVER, ['success']], JSON.stringify(r));
    assert.equal(r.calls.filter((c) => c.operation === 'review.read').length, 1);
  });

  for (const [title, [review, code, words]] of Object.entries(TABLE)) {
    test(`${title}: not measured, exit 2, and the task is not delivered`, async () => {
      await doubtful();
      say(p, s.entry());
      p.state.review = review;
      const r = await ask();
      const { state, confirmed, unproven, outcome, reason, added } = taskIn(r);
      assert.deepEqual([r.exitCode, r.verdict, outcome, state, confirmed, added.at(-1).to], [2, 'could-not-measure', 'could-not-measure', 'in_release', null, 'in_release'], JSON.stringify(r));
      assert.deepEqual([unproven.blocked, unproven.lapsed.code, unproven.canConfirm], [code, code, null]);
      assert.match(reason, words);
      assert.match(renderReconcile(r), words);
      assert.deepEqual(conclusions(), ['pending']);
    });
  }

  test('the adapter of the platform cannot read the rule: not measured', async () => {
    await doubtful();
    say(p, s.entry());
    const ctx = p.ctx(root);
    const whole = adapterFor(p.server.url);
    const without = { ...whole, create: (x) => { const { readReview, ...rest } = whole.create(x); return rest; } };
    const r = await ask({ ...ctx, http: { ...ctx.http, adapters: { facts: { github: without } } } });
    assert.deepEqual([r.exitCode, taskIn(r).unproven.blocked], [2, 'review-not-seen'], JSON.stringify(r));
  });

  test('it was recorded, and the rule went away: the step stays, and is not proven now', async () => {
    await doubtful();
    say(p, s.entry());
    assert.equal((await ask()).exitCode, 0);
    const steps = Object.keys(p.record());
    p.state.review = { ...ENFORCED, required: false };
    const r = await ask();
    assert.deepEqual([r.exitCode, taskIn(r).state, taskIn(r).outcome, conclusions()], [2, 'delivered', 'could-not-measure', ['pending']], JSON.stringify(r));
    assert.match(taskIn(r).reason, NOT_ENFORCED);
    assert.deepEqual(Object.keys(p.record()), steps);
    assert.equal(verifyLedger(p.ctx(root)).verdict, 'intact');
    p.state.review = ENFORCED;
    assert.deepEqual([(await ask()).exitCode, conclusions()], [0, ['success']]);
  });

  test('nothing is named: while the rule is not seen, a task that rests on words is looked at again each time, and only then', async () => {
    const own = await platform();
    try {
      const at = own.clone();
      const [words, plain] = [storyOn(own, 1), storyOn(own, 2)];
      git(at, ['fetch', '-q', 'origin']);
      for (const step of [words.first(), words.first(RED), words.newer(2, words.commits.rewritten)]) await look(own, at, step);
      say(own, words.entry());
      own.state.review = ENFORCED;
      assert.equal(taskIn(await look(own, at, { task: words.id, facts: words.facts })).confirmed.by.accountId, APPROVER.accountId);
      await look(own, at, plain.first());
      assert.equal((await look(own, at, { task: plain.id, facts: plain.facts })).exitCode, 0);
      const all = () => reconcile(own.ctx(at));
      const read = (r, operation) => r.calls.filter((c) => c.operation === operation).map((c) => c.path.split('/').at(-1));
      const said = () => Object.fromEntries([words, plain].map((x) => [x.id, own.state.checks[x.commits.head].conclusion]));

      const seen = await all();
      assert.deepEqual([seen.exitCode, read(seen, 'task.read'), read(seen, 'review.read').length], [0, [], 1], 'the rule is asked for once, and no finished task is read');
      const steps = Object.keys(own.record());
      for (const review of [{ ...ENFORCED, required: false }, { ...ENFORCED, bypass: null }, { raw: { status: 404, json: {} } }]) {
        own.state.review = review;
        own.state.checks[words.commits.head].conclusion = 'success';
        const r = await all();
        assert.deepEqual([r.exitCode, r.verdict, read(r, 'task.read'), said()], [2, 'could-not-measure', [words.id], { [words.id]: 'pending', [plain.id]: 'success' }], JSON.stringify(r));
        assert.deepEqual([taskIn(r).id, taskIn(r).state, taskIn(r).outcome], [words.id, 'delivered', 'could-not-measure']);
      }
      assert.deepEqual([(await all()).exitCode, said()[words.id]], [2, 'pending'], 'and again on the next run');
      assert.deepEqual(Object.keys(own.record()), steps, 'nothing is added to the record');
      own.state.review = ENFORCED;
      assert.deepEqual([(await all()).exitCode, said()[words.id]], [0, 'pending'], 'the rule is back: the check changes when the task is named');
      assert.deepEqual([(await reconcile(own.ctx(at), { task: words.id })).exitCode, said()[words.id]], [0, 'success']);
    } finally { await own.close(); }
  });

  test('nothing is named: the same for a task that an earlier release had delivered, where only the file holds the words', async () => {
    const own = await platform();
    try {
      const at = own.clone();
      const x = storyOn(own, 1);
      git(at, ['fetch', '-q', 'origin']);
      await look(own, at, x.first());
      assert.equal((await look(own, at, { task: x.id, facts: x.facts })).exitCode, 0);
      await look(own, at, x.first(RED));
      await look(own, at, x.newer(2, x.commits.rewritten));
      say(own, x.entry());
      own.state.review = ENFORCED;
      const r = await look(own, at, { task: x.id, facts: x.facts });
      const said = () => own.state.checks[x.commits.head].conclusion;
      assert.deepEqual([r.exitCode, taskIn(r).added.length, taskIn(r).confirmed?.by, said()], [0, 0, APPROVER, 'success'], JSON.stringify(r));
      own.state.review = { ...ENFORCED, required: false };
      const later = await reconcile(own.ctx(at));
      assert.deepEqual([later.exitCode, said()], [2, 'pending'], JSON.stringify(later));
    } finally { await own.close(); }
  });

  test('status does not ask the platform, and says beside the words that it did not look at the rule', async () => {
    await doubtful();
    say(p, s.entry());
    p.state.review = ENFORCED;
    assert.equal((await ask()).exitCode, 0);
    const shown = status(p.ctx(root), { key: s.id });
    assert.deepEqual([shown.exitCode, shown.tasks[0].confirmed.by, shown.tasks[0].confirmed.review], [0, APPROVER, 'not-looked-at']);
    const text = renderStatus(shown);
    assert.match(text, new RegExp(`delivered, confirmed by github 1002[^]*was not looked at here[^]*reconcile --task ${s.id}`));
    say(p);
    const other = storyOn(p, 2);
    await look(p, root, other.first());
    await look(p, root, { task: other.id, facts: other.facts });
    assert.doesNotMatch(renderStatus(status(p.ctx(root), { key: other.id })), /was not looked at here/);
  });

  test('a task that was replaced keeps no neutral check either', async () => {
    await doubtful();
    say(p, s.entry((e) => { e.meaning = 'replaced'; e.replacedBy = 'ORD-150'; }));
    assert.equal((await ask()).exitCode, 0);
    assert.deepEqual(conclusions(), ['neutral']);
    p.state.review = {};
    const r = await ask();
    assert.deepEqual([r.exitCode, taskIn(r).state, conclusions()], [2, 'replaced', ['pending']], JSON.stringify(r));
  });

  test('nobody said anything yet: a person is not asked for words that would not count', async () => {
    await doubtful();
    p.state.review = { ...ENFORCED, bypass: true };
    const r = await ask();
    assert.deepEqual([r.exitCode, taskIn(r).unproven.blocked, taskIn(r).unproven.canConfirm, taskIn(r).unproven.lapsed], [2, 'review-not-enforced', null, null], JSON.stringify(r));
    const text = renderReconcile(r);
    assert.match(text, NOT_ENFORCED);
    assert.doesNotMatch(text, /can settle it/);
    p.state.review = ENFORCED;
    assert.ok(taskIn(await ask()).unproven.canConfirm);
  });

  test('git can tell: the words are not needed, and neither is the rule', async () => {
    await look(p, root, s.first());
    p.state.review = {};
    const r = await ask();
    assert.deepEqual([r.exitCode, taskIn(r).state], [0, 'delivered'], JSON.stringify(r));
    assert.ok(!r.calls.some((c) => c.operation === 'review.read'), 'and nothing is asked about it');
  });
});

describe('the delivery file is the one of the commit, not one that the clone shows in its place', () => {
  test('its object was replaced in this clone: the words that only this clone shows count for nothing', async () => {
    await doubtful();
    p.state.review = ENFORCED;
    assert.equal((await ask()).exitCode, 2, 'nobody said anything in the real one');
    const own = p.clone();
    const object = git(own, ['rev-parse', 'origin/main:.emberdoor/delivery.json']);
    const file = path.join(tempDir(), 'other.json');
    fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(git(own, ['cat-file', 'blob', object])), schema: 'tenant.v2', confirmations: [s.entry()] }));
    git(own, ['replace', object, git(own, ['hash-object', '-w', '--no-filters', file])]);
    assert.match(git(own, ['show', 'origin/main:.emberdoor/delivery.json']), /still-there/, 'plain git shows the other one');
    const steps = Object.keys(p.record());
    const r = await reconcile(p.ctx(own), { task: s.id });
    assert.deepEqual([r.exitCode, taskIn(r).state, taskIn(r).confirmed, conclusions()], [2, 'in_release', null, ['pending']], JSON.stringify(r));
    assert.deepEqual(Object.keys(p.record()), steps, 'and nothing was added to the record');
  });
});

describe('check', () => {
  const entry = { task: 'ORD-142', release: { id: 'r-8', commit: 'a'.repeat(40) }, laterCommits: ['b'.repeat(40)], meaning: 'still-there', by: APPROVER, at: '2026-12-24T10:00:00Z', reason: 'The order is still sent' };
  const withWords = (list) => project(tenant((t) => { t.schema = 'tenant.v2'; t.confirmations = list; }));

  test('a file with a confirmation: not measured, exit 2, offline and online, and it says what has to be there', async () => {
    const dir = withWords([entry]);
    const r = emberdoorJson(dir, ['check']);
    assert.deepEqual([r.status, r.data.verdict], [2, 'could-not-measure'], r.all);
    const part = r.data.capabilities.find((c) => c.id === 'confirmations');
    assert.deepEqual([part.state, part.finding, part.reason.code, part.notes.map((x) => x.code)], ['could-not-measure', false, 'review-not-read', ['confirmations-need-review']]);
    assert.doesNotMatch(r.all, /The order is still sent/, 'the words of the person are not repeated');
    const online = await check({ root: dir, kernel, env: {} }, { online: true });
    assert.equal(online.capabilities.find((c) => c.id === 'confirmations').state, 'could-not-measure');
  });

  test('a file without one says nothing about it', () => {
    for (const list of [undefined, []]) {
      const r = emberdoorJson(withWords(list), ['check']);
      assert.equal(r.status, 0, r.all);
      assert.ok(!r.data.capabilities.some((c) => c.id === 'confirmations'));
    }
  });
});
