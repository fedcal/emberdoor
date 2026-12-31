/** Which of seven answers the delivery record gives about one task, from what the program of the plugin printed. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { changeIn, confirm, factOf, isConfirmed, isKnownNotMerged, isNotRead, judge, placesIn, recordIn } from '../../src/core/tasks/delivery-answer.mjs';
import { STATES } from '../../src/core/tasks/steps.mjs';

const AT = '2026-12-31T09:00:00Z';
const FILE = JSON.stringify({ schema: 'tenant.v2', forge: { provider: 'github', repository: 'example/orders' } });
const JIRA = JSON.stringify({ schema: 'tenant.v2', forge: { provider: 'github', repository: 'example/orders' }, tracker: { provider: 'jira', site: 'https://example.atlassian.net', project: 'PRE' } });
const taskOf = (key = '70', source = {}) => ({ id: 'x', key, source: { provider: 'github', place: 'example/orders', ...source } });
const entry = (id, state, ref = null) => ({ id, state, since: AT, cause: { kind: 'fact', ref, link: null } });
const report = (more = {}) => ({ command: 'status', format: 1, verdict: 'shown', exitCode: 0, record: { branch: 'emberdoor/delivery', tip: 'a'.repeat(40), fetchedAt: AT }, problems: [], tasks: [], releases: [], ...more });
const said = (value, code = value.exitCode) => ({ code, stdout: JSON.stringify(value) });
const read = (more, file = FILE) => ({ state: 'read', file, rewritten: false, ...recordIn(said(report(more))) });

describe('what the program printed of the record', () => {
  test('the tasks, the releases, the problems and the commit', () => {
    const found = recordIn(said(report({ tasks: [entry('70', 'merged', 'change/4')], verdict: 'findings', exitCode: 1, problems: [{ path: 'tasks/71/1.json', message: 'not JSON' }] })));
    assert.deepEqual(found, { tip: 'a'.repeat(40), problems: [{ path: 'tasks/71/1.json', message: 'not JSON' }], tasks: [{ id: '70', state: 'merged', since: AT, by: 'change/4' }], releases: [] });
  });
  const good = report({ tasks: [entry('70', 'merged')] });
  for (const [what, answer] of [
    ['it was refused', { refused: 'timeout' }], ['it could not measure', said(report({ verdict: 'could-not-measure', exitCode: 2 }))], ['no JSON, as an older program', { code: 2, stdout: '' }],
    ['an exit that is not the one it wrote', said(good, 1)], ['a verdict that nobody knows', said({ ...good, verdict: 'fine' })], ['another command', said({ ...good, command: 'read' })],
    ['a newer format', said({ ...good, format: 2 })], ['no list of problems', said({ ...good, problems: undefined })], ['a record that nobody fetched', said({ ...good, record: { ...good.record, fetchedAt: null } })],
    ['a task without a time', said({ ...good, tasks: [{ ...entry('70', 'merged'), since: 'yesterday' }] })], ['the same task twice', said({ ...good, tasks: [entry('70', 'merged'), entry('70', 'planned')] })], ['a list that is JSON and nothing else', { code: 0, stdout: '[]' }], ['nothing', { code: 0, stdout: 'null' }],
  ]) test(`${what} is no reading, and never "there is nothing"`, () => assert.equal(recordIn(answer), null));
});

describe('where the tasks of the project are, by the delivery file of its main branch', () => {
  test('on GitHub, or on Jira with the code on GitHub', () => {
    assert.deepEqual(placesIn(FILE), { provider: 'github', place: 'example/orders', repository: 'example/orders' });
    assert.deepEqual(placesIn(JIRA), { provider: 'jira', place: 'example.atlassian.net/PRE', repository: 'example/orders' });
  });
  for (const [what, file] of [
    ['no JSON', '{'], ['no code platform', '{}'], ['Jira without a project', JIRA.replace('"PRE"', 'null')], ['a list', '[]'],
  ]) test(`${what}: not known`, () => assert.equal(placesIn(file), null));
  test('another platform is another place', () => {
    const elsewhere = [JSON.stringify({ forge: { provider: 'gitlab', repository: 'example/orders' } }), JSON.stringify({ forge: { provider: 'github', site: 'https://git.example.com', repository: 'example/orders' } }), JSON.stringify({ forge: { provider: 'github', repository: 'example/orders' }, tracker: { provider: 'linear' } })];
    for (const file of elsewhere) assert.equal(judge(taskOf(), read({}, file)).answer, 'not-of-this-project', file);
  });
});

describe('the answer about one task', () => {
  const answerOf = (more, task = taskOf(), file) => judge(task, read(more, file)).answer;
  const DAMAGED = [{ path: 'tasks/70/1.json', message: 'not JSON' }];

  test('known: the state and since when, which nobody confirmed yet', () => {
    const found = judge(taskOf(), read({ tasks: [entry('70', 'in_development')] }));
    assert.deepEqual([found.answer, found.confirmed, factOf(found)], ['known', null, { state: 'in_development', since: AT }]);
  });
  test('no record: the branch is not there, or it says nothing of this task', () => {
    assert.equal(answerOf({ record: { branch: 'emberdoor/delivery', tip: null, fetchedAt: AT } }), 'no-record');
    assert.equal(answerOf({ tasks: [entry('71', 'merged')] }), 'no-record');
  });
  test('damaged steps are not "no record", whether or not the task is in what is left', () => {
    for (const tasks of [[], [entry('70', 'merged')]]) {
      const found = judge(taskOf(), read({ tasks, problems: DAMAGED, verdict: 'findings', exitCode: 1 }));
      assert.deepEqual([found.answer, found.problems, factOf(found)], ['damaged', DAMAGED, null]);
    }
  });
  test('a branch that no longer has what this app saw is damaged', () => {
    assert.equal(judge(taskOf(), { ...read({ tasks: [entry('70', 'merged')] }), rewritten: true }).answer, 'damaged');
  });
  test('the task of another project is another task, also with the same number', () => {
    const tasks = [entry('70', 'merged'), entry('PRE-7', 'merged')];
    assert.equal(answerOf({ tasks }, taskOf('70', { place: 'example/other' })), 'not-of-this-project');
    assert.equal(answerOf({ tasks }, taskOf('PRE-7', { provider: 'jira', place: 'example.atlassian.net/PRE' })), 'not-of-this-project');
    assert.equal(answerOf({ tasks }, taskOf('70'), JIRA), 'not-of-this-project');
    assert.equal(answerOf({ tasks }, taskOf('PRE-7', { provider: 'jira', place: 'example.atlassian.net/PRE' }), JIRA), 'known');
    assert.equal(answerOf({ tasks }, taskOf('70', { place: 'Example/Orders' })), 'known', 'GitHub does not look at capital letters');
  });
  test('damage of a record is not said to the task of another project', () => {
    assert.equal(answerOf({ problems: DAMAGED, verdict: 'findings', exitCode: 1 }, taskOf('70', { place: 'example/other' })), 'not-of-this-project');
  });
  test('not used and not read keep their names, with the reason', () => {
    assert.equal(judge(taskOf(), { state: 'not-used' }).answer, 'not-used');
    const off = judge(taskOf(), { state: 'not-read', reason: 'not-fetched' });
    assert.deepEqual([off.answer, off.reason, factOf(off)], ['not-read', 'not-fetched', null]);
    assert.deepEqual([judge(taskOf(), read({}, '{')).answer, judge(taskOf(), read({}, '{')).reason], ['not-read', 'delivery-file']);
  });
  test('of a task in a release the state is that of its release, when the record has it', () => {
    const tasks = [entry('70', 'in_release', 'release/r-7')];
    assert.equal(factOf(judge(taskOf(), read({ tasks, releases: [entry('r-6', 'cut'), entry('r-7', 'live')] }))).state, 'live');
    assert.equal(factOf(judge(taskOf(), read({ tasks, releases: [entry('r-6', 'live')] }))).state, 'in_release');
  });
  test('only what was not read, is damaged or contradicts itself is said to be not read', () => {
    assert.deepEqual(['known', 'no-record', 'not-used', 'not-of-this-project', 'not-read', 'damaged', 'contradictory'].filter((answer) => isNotRead({ answer })), ['not-read', 'damaged', 'contradictory']);
  });
});

describe('what GitHub shows of the change of a task', () => {
  const change = (more) => ({ fact: 'change', status: 'known', value: 'open', reason: null, ...more });
  const shown = (facts, more = {}) => said({ command: 'read', format: 1, verdict: 'shown', exitCode: 0, gaps: [], tasks: [{ id: '70', state: null, facts }], ...more });
  const CUT = { gaps: [{ what: 'changes', reason: 'there are more than were read', failed: false }] };
  test('merged, open or none', () => {
    assert.equal(changeIn(shown([change({ value: 'merged' })]), '70'), 'merged');
    assert.equal(changeIn(shown([change()], CUT), '70'), 'open');
    assert.equal(changeIn(shown([change({ status: 'none', value: null })]), '70'), 'none');
  });
  for (const [what, answer] of [
    ['a list that was cut', shown([change({ status: 'none', value: null })], CUT)], ['a change from a fork, which was not counted', shown([change({ status: 'none', value: null, reason: '1 from a fork' })])],
    ['"not known"', shown([change({ status: 'not-known', value: null })])], ['a part that was not given', shown([change({ value: 'merged' })], { verdict: 'could-not-measure', exitCode: 2 })],
    ['no such task, or one that this account may not see', said({ command: 'read', format: 1, verdict: 'unknown', exitCode: 1, gaps: [], tasks: [] })], ['an empty body', { code: 0, stdout: '' }], ['a refusal', { refused: 'stopped' }],
    ['another task', said({ command: 'read', format: 1, verdict: 'shown', exitCode: 0, gaps: [], tasks: [{ id: '7', facts: [change({ value: 'merged' })] }] })], ['no facts', shown(undefined)], ['a word that nobody knows', shown([change({ value: 'queued' })])],
  ]) test(`${what} is not known, and never "none"`, () => assert.equal(changeIn(answer, '70'), null));
});

describe('the record and GitHub together', () => {
  const both = (state, change, by) => { const found = confirm(judge(taskOf(), read({ tasks: [entry('70', state, by)], releases: [entry('r-7', 'live')] })), change); return found.answer === 'contradictory' ? 'contradictory' : found.confirmed; };
  const ROWS = [
    // state, merged, open, none, not known
    ...['in_verification', 'dev_queued', 'in_functional_test'].map((state) => [state, 'contradictory', true, false, false]), // each began with a change, so "none" only says that nobody finds it
    ['in_development', 'contradictory', true, true, false], ['blocked', 'contradictory', true, true, false], ['mergeable', 'contradictory', true, false, false],
    ['merged', true, false, 'contradictory', false], ['in_release', true, false, 'contradictory', false], ['delivered', true, false, 'contradictory', false],
    ['cancelled', 'contradictory', true, true, false], ['replaced', false, false, false, false], ['in_the_moon', false, false, false, false],
  ];
  for (const [state, ...expected] of ROWS) test(`${state}`, () => assert.deepEqual(['merged', 'open', 'none', null].map((change) => both(state, change, 'release/r-7')), expected));

  test('a contradiction keeps both words, and gives no fact', () => {
    const found = confirm(judge(taskOf(), read({ tasks: [entry('70', 'in_development')] })), 'merged');
    assert.deepEqual([found.answer, found.recorded, found.change, factOf(found)], ['contradictory', { state: 'in_development', since: AT }, 'merged', null]);
  });
  test('GitHub alone never makes up for the record', () => {
    for (const raw of [{ state: 'not-used' }, { state: 'not-read', reason: 'timeout' }, read({})]) for (const change of ['merged', 'open', 'none']) assert.equal(factOf(confirm(judge(taskOf(), raw), change)), null);
  });
  test('only a record that was confirmed lets through what cannot be taken back', () => {
    const facts = (deliveryRead, delivery = { state: 'merged', since: AT }) => ({ delivery, deliveryRead, unread: [] });
    assert.equal(isConfirmed(facts({ answer: 'known', confirmed: true })), true);
    assert.equal(isConfirmed({ ...facts({ answer: 'known', confirmed: true }), unread: ['delivery'] }), false, 'what was not read confirms nothing');
    for (const one of [facts({ answer: 'known', confirmed: false }), facts({ answer: 'known', confirmed: null }), facts(undefined), facts(null), facts({ answer: 'known', confirmed: true }, null), facts({ answer: 'contradictory', confirmed: true })]) assert.equal(isConfirmed(one), false, JSON.stringify(one));
  });
  test('a release says which tasks it has, and one that does not say it well says nothing', () => {
    const release = (items) => ({ ...entry('r-7', 'live'), items });
    const itemsOf = (items) => recordIn(said(report({ releases: [release(items)] }))).releases[0].items;
    assert.deepEqual([itemsOf(['70', '71']), itemsOf([]), itemsOf(['70', 7]), itemsOf('70'), itemsOf(undefined)], [['70', '71'], [], null, null, null]);
  });

  describe('nothing of the task is merged, which a cancelling takes', () => {
    const release = (more) => ({ ...entry('r-7', 'rejected'), items: ['70'], ...more });
    const facts = ({ state = 'in_development', change = 'none', releases = [], unread = [] }) => {
      const found = confirm(judge(taskOf(), read({ tasks: [entry('70', state)], releases })), change);
      return { delivery: factOf(found), deliveryRead: found, unread };
    };
    test('is known when GitHub gave the whole list and has no change, and no release ever had the task', () => {
      for (const state of ['planned', 'assigned', 'in_development', 'blocked']) assert.equal(isKnownNotMerged(facts({ state })), true, state);
      assert.equal(isKnownNotMerged(facts({ releases: [release({ items: ['71'] })] })), true);
    });
    test('is not known while a change is open: an older one may be merged, and GitHub names only the newest', () => {
      for (const state of ['in_development', 'in_verification', 'mergeable']) assert.equal(isKnownNotMerged(facts({ state, change: 'open' })), false, state);
      assert.equal(isConfirmed(facts({ state: 'mergeable', change: 'open' })), true, 'the merge of the open one goes on');
    });
    test('is not so for a task that a release had and sent back, whatever GitHub finds', () => {
      for (const change of ['none', 'open']) assert.equal(isKnownNotMerged(facts({ change, releases: [release()] })), false, change);
      assert.equal(isKnownNotMerged(facts({ releases: [release({ items: undefined })] })), false, 'nor when a release does not say what it has');
    });
    test('is not known in a state that a change began, after the merge, or without a confirmed record', () => {
      for (const state of ['in_verification', 'dev_queued', 'in_functional_test', 'mergeable', 'merged', 'delivered', 'replaced']) for (const change of ['merged', 'open', 'none', null]) assert.equal(isKnownNotMerged(facts({ state, change })), false, `${state} ${change}`);
      assert.equal(isKnownNotMerged(facts({ change: null })), false);
      assert.equal(isKnownNotMerged(facts({ unread: ['delivery'] })), false);
      for (const deliveryRead of [undefined, null, judge(taskOf(), read({ tasks: [entry('70', 'planned')] }))]) assert.equal(isKnownNotMerged({ delivery: { state: 'planned', since: AT }, deliveryRead, unread: [] }), false);
    });
  });

  test('every state of a task has its side of the merge', () => {
    const ofTasks = Object.keys(STATES).slice(0, Object.keys(STATES).indexOf('cut'));
    assert.deepEqual(ofTasks.filter((state) => both(state, 'merged') === false), ['replaced']);
  });
});
