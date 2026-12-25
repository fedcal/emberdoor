/** Who may approve an analysis, and which answers count (ADR-0013, section 4; interface 1.2 and 1.3). */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { groupOf, isOwnWork, judged, lettingGo, mayApprove } from '../../src/core/tasks/may-approve.mjs';
import { approvalIn, taskRulesOf } from '../../src/core/tasks/rules.mjs';
import { taskFrom } from '../tasks/platform.mjs';

const MARTA = { provider: 'github', accountId: '9919' };
const LUCA = { provider: 'github', accountId: '583231' };
const ANNA = { provider: 'github', accountId: '77' };
const LUCAS_MAIL = '583231+luca@users.noreply.github.com';
const MINE = 'marta@example.invalid';
const rulesWith = (approvers, members = []) => taskRulesOf({ state: 'read', branch: 'main', commit: 'a'.repeat(40), text: JSON.stringify({ schema: 'task-rules.v1', members, approvers: { analysis: approvers } }) });
const by = (email, number = 1) => ({ number, by: 'x', email });
/** Marta looks at a task that Luca analysed; she is on the list and he is not. */
const given = ({ rules = rulesWith([MARTA], [LUCA]), me = MARTA, email = MINE, work = [by(LUCAS_MAIL)], task = taskFrom() } = {}) => ({ rules, me, email, work, task });
const ALONE = { rules: rulesWith([MARTA]), work: [by(MINE)] };

describe('who may', () => {
  test('one or more people, own work or not, on the list or not, and the list missing', () => {
    const rows = [
      ['another person on the list', {}, null, false],
      ['who wrote a version, in a group', { work: [by(LUCAS_MAIL), by(MINE, 2)] }, 'own-work', true],
      ['who is not on the list', { me: LUCA, email: 'luca@example.invalid' }, 'not-on-the-list', true],
      ['who works alone, their own work', ALONE, null, true],
      ['who works alone, and did not write it by git', { ...ALONE, work: [] }, null, false],
      ['nobody on the list', { rules: rulesWith([], [MARTA]) }, 'nobody', false],
      ['no list on the main branch', { rules: taskRulesOf({ state: 'absent' }) }, 'nobody', false],
      ['a list that is damaged', { rules: taskRulesOf({ state: 'read', commit: 'a', text: '{' }) }, 'rules-damaged', false],
      ['a list that could not be fetched', { rules: taskRulesOf({ state: 'not-fetched' }) }, 'rules-not-read', false],
      ['an account that is not known', { me: null }, 'account-not-known', false],
    ];
    for (const [what, more, reason, ownWork] of rows) {
      const said = mayApprove(given(more));
      assert.deepEqual([said.may, said.reason, said.ownWork], [reason === null, reason, ownWork], what);
    }
  });

  test('a list with one name and a second person who worked is a group of two', () => {
    assert.equal(groupOf(given(ALONE)), 'alone');
    const second = { ...ALONE, work: [by(MINE), by('somebody@example.invalid', 2)] };
    assert.deepEqual([groupOf(given(second)), mayApprove(given(second)).reason], ['group', 'own-work']);
    const assigned = { ...ALONE, task: taskFrom({ assignees: [LUCA.accountId] }) };
    assert.deepEqual([groupOf(given(assigned)), mayApprove(given(assigned)).reason], ['group', 'own-work']);
    assert.equal(groupOf(given({ ...ALONE, task: taskFrom({ assignees: [MARTA.accountId] }) })), 'alone');
  });

  test('when nobody knows whether somebody else worked, it counts as a group', () => {
    const unknown = [{ task: taskFrom({ assignees: null }) }, { task: taskFrom({ provider: 'jira', place: 'PRE', assignees: ['5b10a'] }) }];
    for (const more of unknown) assert.deepEqual([groupOf(given({ ...ALONE, ...more })), mayApprove(given({ ...ALONE, ...more })).reason], ['not-known', 'own-work']);
    assert.equal(groupOf(given({ rules: taskRulesOf({ state: 'absent' }) })), 'group', 'two are seen without any list');
    assert.equal(groupOf(given({ rules: taskRulesOf({ state: 'absent' }), work: [] })), 'not-known');
  });

  test('a task that is only here is sent first, in a group and when that is not known; alone it is approved here', () => {
    const task = taskFrom({ provider: 'local', place: '', sourceId: 'LOCAL-t7kq2m' });
    assert.equal(mayApprove(given({ task })).reason, 'send-first');
    assert.equal(mayApprove(given({ task, me: LUCA })).reason, 'send-first', 'also for who is not on the list');
    assert.deepEqual([mayApprove(given({ ...ALONE, task })).may, mayApprove(given({ ...ALONE, task })).ownWork], [true, true]);
  });

  test('whose work it is: the address that git has, and the number that GitHub puts in it', () => {
    assert.equal(isOwnWork(given({ work: [by('MARTA@example.invalid')] }), MARTA), true);
    assert.equal(isOwnWork(given(), LUCA), true);
    assert.equal(isOwnWork(given({ work: [by('9919+m@users.noreply.github.com')], email: null }), MARTA), true);
    assert.equal(isOwnWork(given({ work: [by('9919+m@users.noreply.github.com.example.invalid')], email: null }), MARTA), false);
    assert.equal(isOwnWork(given({ work: [by(LUCAS_MAIL, 3)] }), LUCA, 2), false, 'a version that came after the one that was approved');
  });
});

describe('which answers count', () => {
  const NOW = Date.parse('2026-12-25T10:00:00Z');
  const file = (more = {}) => approvalIn(JSON.stringify({
    schema: 'approval.v1', subject: { kind: 'analysis', id: '70', version: 1, document: `sha256:${'a'.repeat(64)}`, task: `sha256:${'b'.repeat(64)}` },
    answer: 'yes', by: MARTA, ownWork: false, at: '2026-12-25T09:30:00Z', enforcement: 'stated', ...more,
  }), { now: NOW });

  test('a yes of somebody on the list, and none of the others', () => {
    assert.equal(judged(given(), file()), true);
    for (const [what, more, about] of [
      ['not on the list', { by: LUCA }, {}],
      ['not on the list, and wrote nothing of it', { by: ANNA }, {}],
      ['taken off the list since', {}, { rules: rulesWith([ANNA], [LUCA, MARTA]) }],
      ['who says that it is their own work, in a group', { ownWork: true }, {}],
      ['who does not say so, and wrote it', {}, { work: [by('9919+m@users.noreply.github.com')] }],
      ['a list that nobody could read', {}, { rules: taskRulesOf({ state: 'not-fetched' }) }],
      ['a file that breaks the contract', { enforcement: 'enforced' }, {}],
    ]) assert.equal(judged(given(about), file(more)), false, what);
    assert.equal(judged(given(ALONE), file({ ownWork: true })), true, 'alone it counts, and stays written');
    assert.equal(judged(given(), approvalIn('not json')), false);
    assert.equal(judged(given(), approvalIn('{}')), false);
  });

  test('a clock that is an hour ahead: the yes does not count, the no and the withdrawal do', () => {
    const at = '2026-12-25T11:00:00Z';
    assert.deepEqual(['yes', 'no', 'withdrawn'].map((answer) => judged(given(), file({ answer, at }))), [false, true, true]);
    assert.equal(judged(given(), file({ answer: 'withdrawn', at, enforcement: 'x' })), false, 'when nothing else is wrong with it');
    assert.equal(judged(given(), file({ answer: 'withdrawn', at, by: LUCA })), false);
  });
});

test('each no that lets somebody go is named, with what was looked at', () => {
  const touches = { code: { answer: 'no', point: 'Files: only texts' }, 'customer-data': { answer: 'yes', point: 'C1' }, access: { answer: 'no', point: 'x' }, licences: { answer: 'not-known', point: null } };
  assert.deepEqual(lettingGo(touches), [{ area: 'code', point: 'Files: only texts' }]);
  assert.deepEqual(lettingGo({ ...touches, 'customer-data': { answer: 'no', point: 'Risks' } }).map(({ area }) => area), ['code', 'customer-data']);
  assert.deepEqual(lettingGo({}), []);
});
