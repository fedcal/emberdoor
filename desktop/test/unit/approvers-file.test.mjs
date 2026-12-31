/** The text of tasks.json that screens E-46 and E-47 write: who is in the group and who approves, and nothing else changed. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { approversIn, nextApproversText } from '../../src/core/tasks/approvers-file.mjs';
import { changeOf, RULES_NAME } from '../../src/core/tasks/rules.mjs';

const github = (accountId) => ({ provider: 'github', accountId });
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const FILE = json({ schema: 'task-rules.v1', members: [github('1'), { provider: 'jira', accountId: 'j-9' }, github('2')], approvers: { analysis: [github('1')] }, automatic: { taking: 'alone-and-tell' }, limits: { openTasksEach: 3 } });

describe('who is in the group and who approves', () => {
  test('a new file has accounts only, and passes its contract', () => {
    const text = nextApproversText(null, { members: ['1', '2'], approvers: ['2'] });
    assert.deepEqual(JSON.parse(text), { schema: 'task-rules.v1', members: [github('1'), github('2')], approvers: { analysis: [github('2')] } });
    assert.deepEqual(changeOf(RULES_NAME, null, text).problems, []);
    assert.equal(changeOf(RULES_NAME, null, text).difference.creates, true);
  });
  test('an empty list of approvers is written as empty', () => {
    assert.deepEqual(JSON.parse(nextApproversText(null, { members: ['1'], approvers: [] })).approvers, { analysis: [] });
  });
  test('in a file that is there only the two lists change; accounts of another platform stay', () => {
    const next = JSON.parse(nextApproversText(FILE, { members: ['2', '3'], approvers: ['3'] }));
    assert.deepEqual(next.members, [{ provider: 'jira', accountId: 'j-9' }, github('2'), github('3')]);
    assert.deepEqual(next.approvers, { analysis: [github('3')] });
    assert.deepEqual([next.automatic, next.limits], [{ taking: 'alone-and-tell' }, { openTasksEach: 3 }]);
  });
  test('the same choice gives the same text', () => {
    assert.equal(nextApproversText(FILE, { members: ['1', '2'], approvers: ['1'] }), FILE);
  });
  test('reads the accounts of GitHub from a file, and nothing from what is not one', () => {
    assert.deepEqual(approversIn(FILE), { members: ['1', '2'], approvers: ['1'], others: 1, otherApprovers: 0 });
    assert.equal(approversIn('{ "schema": '), null);
    assert.equal(approversIn(json({ schema: 'task-rules.v1' })), null);
  });
});
