/** In a group, a version whose address is of no known account: the yes needs the word of who gives it, and an address of their own stops it. */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createAnalysisBranch } from '../../src/computer/tasks/analysis-branch.mjs';
import { judged, mayApprove, STATED } from '../../src/core/tasks/may-approve.mjs';
import { approvalIn } from '../../src/core/tasks/rules.mjs';
import { TEXTS } from '../../src/locales/index.mjs';
import approvalPart from '../../src/parts/analysisApproval/part.mjs';
import { repository } from '../tasks/analysis-repo.mjs';
import { whole } from '../tasks/analysis-text.mjs';
import { approvalsWorld, LUCA, MARTA, NOW } from '../tasks/approvals.mjs';
import { taskFrom } from '../tasks/platform.mjs';

const [MINE, FORMER, OTHER] = ['marta@example.invalid', 'marta@before.invalid', 'someone@example.invalid'];
const LUCAS = '583231+luca@users.noreply.github.com';
const by = (email, number = 1) => ({ number, by: 'x', email });
const given = (more) => ({ rules: { state: 'read', wasRead: true, approvers: [MARTA], members: [LUCA] }, me: MARTA, email: MINE, emails: [FORMER, MINE], work: [by(OTHER)], task: taskFrom(), ...more });
const last = (world) => JSON.parse(world.there.at(-1));
const keysOf = ({ title, lines, button }) => [title, ...lines, button].map(([key]) => key.replace('confirm.analysisApproval.', ''));

describe('who may', () => {
  test('may, and the versions that nobody can place are named; of a known account there are none', () => {
    const { may, unplaced } = mayApprove(given({ work: [by(LUCAS), by(OTHER, 2), by('SOMEONE@example.invalid', 3), by('b@example.invalid', 4)] }));
    assert.deepEqual([may, unplaced], [true, [{ email: OTHER, versions: [2, 3] }, { email: 'b@example.invalid', versions: [4] }]]);
    assert.deepEqual(mayApprove(given({ work: [by(LUCAS)] })).unplaced, []);
  });

  test('an address that git knows for this person is theirs, also one of before', () => {
    for (const email of [MINE, FORMER, 'Marta@Before.invalid', '9919+m@users.noreply.github.com']) {
      const { reason, ownWork, unplaced } = mayApprove(given({ work: [by(LUCAS), by(email, 2)] }));
      assert.deepEqual([reason, ownWork, unplaced], ['own-work', true, []], email);
    }
  });
});

test('a yes counts for nobody without that word, and with it for all; a no and a withdrawal need none', () => {
  const file = (more) => approvalIn(JSON.stringify({ schema: 'approval.v1', subject: { kind: 'analysis', id: '70', version: 1, document: `sha256:${'a'.repeat(64)}`, task: `sha256:${'b'.repeat(64)}` }, answer: 'yes', by: MARTA, ownWork: false, at: NOW, enforcement: 'stated', ...more }), { now: Date.parse(NOW) });
  for (const me of [MARTA, LUCA, null]) {
    const seen = given({ me, email: me === MARTA ? MINE : null, emails: [] });
    assert.deepEqual([{}, { reason: 'Stated' }, { reason: STATED }].map((more) => judged(seen, file(more))), [false, false, true]);
    assert.deepEqual(['no', 'withdrawn'].map((answer) => judged(seen, file({ answer, reason: 'x' }))), [true, true]);
  }
  assert.equal(judged(given({ work: [by(LUCAS)] }), file({})), true, 'the number says who it was');
  assert.equal(judged(given({ work: [by(LUCAS), by(OTHER, 2)] }), file({})), true, 'a version after the one that was approved');
  assert.equal(judged(given({ work: [by(FORMER)] }), file({ reason: STATED })), false, 'their word does not count against what is known');
});

describe('a yes to such a version', () => {
  test('is given with their word, in the question and in the file', async () => {
    const world = approvalsWorld({ writer: OTHER });
    assert.deepEqual((await world.look()).right.unplaced, [{ email: OTHER, versions: [1] }]);
    assert.deepEqual(await world.approve(), { outcome: 'done' });
    assert.deepEqual(keysOf(world.dialogs[0]), ['yes', 'what', 'who', 'yes.unplaced', 'yes.unplaced.one', 'yes.not-mine', 'yes.there', 'stated', 'yes.not-mine.do']);
    assert.deepEqual([last(world).reason, last(world).ownWork, JSON.stringify(last(world)).includes(OTHER)], ['Stated by the approver, not checked: I did not write any version of this analysis.', false, false]);
    assert.equal((await world.step()).step, 'in-development');
    const { last: shown } = await world.look();
    assert.deepEqual([shown.isStated, shown.reason], [true, null]);
    for (const [key, values] of world.dialogs[0].lines.concat([world.dialogs[0].button])) for (const language of ['en', 'it']) {
      const text = approvalPart.words[language][key] ?? TEXTS[language][key];
      assert.ok(text, `${language} ${key}`);
      assert.deepEqual([...text.matchAll(/\{(\w+)\}/g)].map(([, name]) => name).filter((name) => !Object.hasOwn(values, name)), [], key);
    }
  });

  test('is refused when the address is one of theirs, and a known account needs no word', async () => {
    const own = approvalsWorld({ writer: FORMER, unread: { author: () => ({ name: 'Marta Riva', email: MINE, emails: [FORMER, MINE] }) } });
    assert.deepEqual([await own.approve(), own.dialogs.length], [{ outcome: 'refused', reason: 'own-work' }, 0]);
    const known = approvalsWorld();
    await known.approve();
    assert.deepEqual([last(known).reason, keysOf(known.dialogs[0]).includes('yes.not-mine')], [undefined, false]);
  });

  test('is not written when who the address is of changed under the question', async () => {
    const world = approvalsWorld({ writer: OTHER });
    world.onAsk = () => { world.author = () => ({ name: 'Marta Riva', email: MINE, emails: [OTHER, MINE] }); };
    assert.deepEqual([await world.approve(), world.there], [{ outcome: 'refused', reason: 'own-work' }, []]);
  });

  test('names five addresses and counts the others, and the taking back has its own reason', async () => {
    const world = approvalsWorld({ writer: OTHER });
    for (let i = 0; i < 6; i += 1) world.save(whole({ risks: `Newer ${i}.` }));
    world.versions = world.versions.map((one, i) => ({ ...one, email: `p${i}@example.invalid` }));
    await world.approve();
    const lines = world.dialogs[0].lines.filter(([key]) => /unplaced\.(one|more)/.test(key));
    assert.deepEqual([lines.length, lines[0][1], lines.at(-1)[1]], [6, { email: 'p0@example.invalid', versions: '1' }, { count: 2 }]);
    await world.withdraw('I wrote it after all');
    assert.equal(last(world).reason, 'I wrote it after all');
  });
});

describe('the addresses of the person', { skip: process.platform === 'win32' && 'not tried on Windows' }, () => {
  const made = [];
  after(() => Promise.all(made.map((one) => one.done())));
  test('are all those that git has, in every one of its settings', async () => {
    const s = await repository();
    made.push(s);
    s.git('config', '--add', 'user.email', FORMER);
    s.git('config', '--add', 'user.email', MINE);
    const { email, emails } = await createAnalysisBranch(s.given).author(s.folder);
    assert.equal(email, MINE);
    assert.deepEqual(emails.slice(-2), [FORMER, MINE]);
  });
});
