/** The answer to a trial: its file in the delivery record, as the plugin reads it, and what is asked before it is written. */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readLedger } from '../../../plugins/emberdoor-delivery/lib/ledger.mjs';
import { kernel } from '../../../plugins/emberdoor-delivery/test/fixtures/kernel.mjs';
import { createApprovalFiles } from '../../src/computer/tasks/approval-files.mjs';
import { RECORD_BRANCH } from '../../src/core/tasks/github-write-paths.mjs';
import { TEXTS } from '../../src/locales/index.mjs';
import approvalPart from '../../src/parts/analysisApproval/part.mjs';
import { repository } from '../tasks/analysis-repo.mjs';
import { approvalsWorld, LUCA, MARTA, NOW } from '../tasks/approvals.mjs';

const COMMIT = 'c'.repeat(40);
const POINTS = [{ condition: 'C1', answer: 'yes' }, { condition: 'C2', answer: 'yes' }];
const trialOf = (more = {}) => ({ release: 'r-7', version: 2, commit: COMMIT, place: 'Staging', conditions: ['C1', 'C2'], approvers: [MARTA], ownWork: false, tip: 'd'.repeat(40), files: [], ...more });
const seen = (more = {}) => ({ release: 'r-7', version: 2, commit: COMMIT, answer: 'yes', points: POINTS, ...more });
function world(trial = trialOf()) {
  const one = approvalsWorld();
  one.trial = trial;
  return Object.assign(one, { answer: (more) => one.services().approvals.answerTrial(one.task, seen(more)) });
}
const said = (one) => one.dialogs.at(-1).lines.map(([key, values]) => [key.replace('confirm.analysisApproval.', ''), values]);

describe('an answer', () => {
  test('is written for the version that was tried, with every point, and only after a dialog', async () => {
    const one = world();
    assert.deepEqual(await one.answer(), { outcome: 'done' });
    const [{ text, ...where }] = one.records;
    assert.deepEqual(where, { release: 'r-7', number: 1, tip: 'd'.repeat(40) });
    assert.deepEqual(JSON.parse(text), { schema: 'approval.v1', answer: 'yes', ownWork: false, enforcement: 'stated', by: MARTA, at: NOW, subject: { kind: 'trial', id: 'r-7', version: 2, commit: COMMIT }, points: POINTS });
    assert.deepEqual(one.change, { kind: 'commit', place: 'example/orders', target: RECORD_BRANCH, with: { commit: one.change.with.commit, expected: 'd'.repeat(40), base: null }, because: '' });
    assert.deepEqual(said(one).map(([key]) => key), ['trial.what', 'who', 'trial.points', 'trial.there', 'stated']);
    assert.deepEqual([one.here, one.there, one.sent], [[], [], []], 'nothing of it is on the branch of the analysis');
    one.agreed = false;
    assert.deepEqual([await one.answer({ answer: 'no' }), one.records.length], [{ outcome: 'cancelled' }, 1]);
  });

  test('a point that is empty is never a yes, whatever the answer is', async () => {
    const wrong = [undefined, [], [POINTS[0]], [POINTS[0], { condition: 'C2', answer: null }], [POINTS[0], { condition: 'C2' }], [POINTS[0], POINTS[0]], [...POINTS, { condition: 'C3', answer: 'yes' }], [POINTS[0], { condition: 'C2', answer: 'withdrawn' }]];
    for (const answer of ['yes', 'no']) for (const points of wrong) {
      const one = world();
      assert.deepEqual([await one.answer({ answer, points }), one.dialogs, one.records], [{ outcome: 'refused', reason: 'point-empty' }, [], []], JSON.stringify(points));
    }
  });

  test('a yes is refused as long as one point is not a yes, and says which', async () => {
    const [no, notTried] = [{ condition: 'C1', answer: 'no' }, { condition: 'C2', answer: 'not-tried' }];
    for (const [points, reason, named] of [[[no, POINTS[1]], 'point-no', ['C1']], [[POINTS[0], notTried], 'point-not-tried', ['C2']], [[no, notTried], 'point-no', ['C1']], [[no, { condition: 'C2', answer: 'no' }], 'point-no', ['C1', 'C2']]]) {
      const one = world();
      assert.deepEqual([await one.answer({ points }), one.dialogs, one.records], [{ outcome: 'refused', reason, points: named }, [], []]);
    }
  });

  test('the dialog names each point that is not a yes, also when there are two hundred', async () => {
    const one = world();
    await one.answer({ answer: 'no', points: [POINTS[0], { condition: 'C2', answer: 'no' }], reason: ' The  old time stays. ' });
    assert.deepEqual(said(one).filter(([key]) => /points|no$|reason/.test(key)), [['trial.points', { yes: 1, no: 1, notTried: 0 }], ['trial.no.points', { points: 'C2' }], ['withdraw.reason', { reason: 'The old time stays.' }]]);
    assert.equal(JSON.parse(one.records[0].text).reason, 'The old time stays.');
    const conditions = Array.from({ length: 200 }, (_, i) => `C${i + 1}`);
    const many = world(trialOf({ conditions }));
    await many.answer({ answer: 'no', reason: 'x'.repeat(200), points: conditions.map((condition, i) => ({ condition, answer: i % 2 ? 'no' : 'not-tried' })) });
    const names = said(many).flatMap(([, { points }]) => (points ? points.split(', ') : []));
    assert.deepEqual([names.length, many.dialogs[0].lines.length <= 20, said(many).every(([, values]) => (values.points ?? '').length <= 190)], [200, true, true]);
  });

  test('what stops it: another version, somebody who is not listed, and everything that nobody knows', async () => {
    const rows = [
      [null, {}, 'trial-not-read'], [trialOf({ approvers: null }), {}, 'trial-not-read'], [trialOf({ ownWork: null }), {}, 'trial-not-read'], [trialOf({ tip: null }), {}, 'trial-not-read'], [trialOf({ conditions: null }), {}, 'trial-not-read'], [trialOf({ conditions: [] }), {}, 'trial-not-read'], [trialOf({ files: null }), {}, 'trial-not-read'],
      [trialOf({ version: 3 }), {}, 'changed'], [trialOf({ commit: 'e'.repeat(40) }), {}, 'changed'], [trialOf({ release: 'r-8' }), {}, 'changed'],
      [trialOf({ approvers: [] }), {}, 'nobody'], [trialOf({ approvers: [LUCA] }), {}, 'not-on-the-list'],
    ];
    for (const [trial, more, reason] of rows) {
      const one = world(trial);
      assert.deepEqual([await one.answer(more), one.dialogs.length, one.records], [{ outcome: 'refused', reason }, 0, []], reason);
    }
    const nobody = world();
    nobody.me = null;
    assert.equal((await nobody.answer()).reason, 'account-not-known');
    const unread = world();
    unread.trialFails = true;
    assert.equal((await unread.answer()).reason, 'trial-not-read');
    const none = world();
    none.restart({ trialNow: undefined });
    assert.equal((await none.answer()).reason, 'trial-not-read', 'as long as nothing reads the trial');
    await assert.rejects(world().answer({ answer: 'maybe' }), /unexpected/);
    await assert.rejects(world().answer({ reason: 'x'.repeat(201) }), /approval-reason/);
  });

  test('a no counts from whoever gives it, and one that wrote the change is marked and not refused', async () => {
    const other = world(trialOf({ approvers: [LUCA] }));
    assert.deepEqual(await other.answer({ answer: 'no' }), { outcome: 'done' });
    const own = world(trialOf({ ownWork: true }));
    assert.deepEqual([await own.answer(), JSON.parse(own.records[0].text).ownWork, said(own).some(([key]) => key === 'trial.own')], [{ outcome: 'done' }, true, true]);
  });

  test('what changes under the dialog stops it, and nothing is written', async () => {
    for (const [change, reason] of [[(w) => { w.trial = trialOf({ version: 3 }); }, 'changed'], [(w) => { w.trial = trialOf({ approvers: [LUCA] }); }, 'not-on-the-list'], [(w) => { w.trial = trialOf({ approvers: [MARTA, LUCA] }); w.me = LUCA; }, 'changed'], [(w) => { w.trial = trialOf({ ownWork: true }); }, 'changed']]) {
      const one = world();
      one.onAsk = () => change(one);
      assert.deepEqual([await one.answer(), one.records], [{ outcome: 'refused', reason }, []]);
    }
  });

  test('is taken back with a reason, by who gave it, and only for this version', async () => {
    const one = world();
    await one.answer();
    const file = { name: '7.json', text: one.records[0].text };
    one.trial = trialOf({ files: [{ name: 'notes.txt', text: 'x' }, file] });
    assert.equal((await one.answer()).reason, 'already');
    await assert.rejects(one.answer({ answer: 'withdrawn', points: undefined }), /approval-reason/);
    assert.deepEqual(await one.answer({ answer: 'withdrawn', points: undefined, reason: 'Not yet' }), { outcome: 'done' });
    const { number, text } = one.records.at(-1);
    assert.deepEqual([number, JSON.parse(text).answer, JSON.parse(text).points, JSON.parse(text).reason], [8, 'withdrawn', undefined, 'Not yet']);
    one.trial = trialOf({ version: 3, commit: 'e'.repeat(40), files: [file] });
    assert.equal((await one.answer({ version: 3, commit: 'e'.repeat(40), answer: 'withdrawn', points: undefined, reason: 'x' })).reason, 'no-yes');
    one.trial = trialOf({ files: [{ name: '1.json', text: file.text.replace(MARTA.accountId, LUCA.accountId) }] });
    assert.equal((await one.answer({ answer: 'withdrawn', points: undefined, reason: 'x' })).reason, 'no-yes');
  });

  test('one that nobody knows about is not taken for an answer to the analysis', async () => {
    const one = world();
    one.outcome = 'unknown';
    assert.deepEqual(await one.answer(), { outcome: 'unknown' });
    one.looked = 'done';
    await one.finish();
    assert.deepEqual([one.sent, one.there, (await one.look()).isUnknown], [[], [], false]);
  });

  test('the dialog has its words in both languages', async () => {
    const one = world(trialOf({ ownWork: true }));
    await one.answer({ answer: 'no', points: [{ condition: 'C1', answer: 'no' }, { condition: 'C2', answer: 'not-tried' }], reason: 'x' });
    await one.answer();
    one.trial = trialOf({ files: [{ name: '1.json', text: one.records[1].text }] });
    await one.answer({ answer: 'withdrawn', reason: 'x' });
    assert.equal(one.dialogs.length, 3);
    for (const { title, button, lines } of one.dialogs) for (const [key, values] of [title, button, ...lines]) for (const language of ['en', 'it']) {
      const text = { ...TEXTS[language], ...approvalPart.words[language] }[key];
      assert.ok(text, `${language} ${key}`);
      for (const [, name] of text.matchAll(/\{(\w+)\}/g)) assert.ok(Object.hasOwn(values, name), `${key} ${name}`);
    }
  });
});

describe('its file', () => {
  let repo;
  before(async () => { repo = await repository(); });
  after(() => repo.done());

  test('is one that the delivery plugin reads: a new file on the record, signed by nobody, and no branch moves', async () => {
    await repo.commit(RECORD_BRANCH, { 'README.md': null });
    repo.git('push', '-q', 'origin', RECORD_BRANCH);
    repo.git('fetch', '-q');
    const tip = repo.git('rev-parse', `refs/remotes/origin/${RECORD_BRANCH}`);
    const one = world();
    await one.answer();
    const [refs, state] = [repo.git('for-each-ref'), await repo.state()];
    const files = createApprovalFiles(repo.given);
    const record = { release: 'r-7', number: 1, tip };
    const made = await files.write(repo.folder, { record, text: one.records[0].text, message: 'record: 1 file\n', at: NOW });
    assert.deepEqual([made.ok, repo.git('for-each-ref'), await repo.state()], [true, refs, state]);
    assert.equal(repo.git('log', '-1', '--format=%P|%an|%ae|%cn|%ce', made.commit), `${tip}|emberdoor-delivery||emberdoor-delivery|`);
    assert.equal(repo.git('diff-tree', '--no-commit-id', '-r', '--name-status', made.commit), 'A\tdecisions/r-7/1.json');
    const content = repo.git('show', `${made.commit}:decisions/r-7/1.json`);
    const { answers, problems } = readLedger(new Map([['decisions/r-7/1.json', { mode: '100644', bytes: Buffer.from(content) }]]), { tenant: 'orders', kernel });
    assert.deepEqual([problems, answers.get('r-7')], [[], [{ ref: 'decision/r-7/1', approval: JSON.parse(one.records[0].text) }]]);
    const taken = await files.write(repo.folder, { record: { ...record, tip: made.commit }, text: '{}\n', message: 'x', at: NOW });
    assert.deepEqual([taken.ok, taken.detail], [false, 'file-is-there'], 'nothing is ever written over');
    for (const release of ['../x', 'a/b', '', '.git']) assert.equal((await files.write(repo.folder, { record: { ...record, release }, text: '{}\n', message: 'x', at: NOW })).ok, false, release);
  });
});
