import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { chosenOf, deliveryMapIn, leftOut, mapsOf, nextText, proposalFor, readMap, stateFor, wordsFor } from '../../src/core/tasks/state-map.mjs';
import { stepOf } from '../../src/core/tasks/step-of.mjs';
import { STEPS } from '../../src/core/tasks/steps.mjs';

const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const FILE = json({ provider: 'github', stepStates: { 'to-do': 'Todo', 'in-development': 'In Progress', done: 'Done' }, otherStates: { 'On Hold': 'stopped' } });
const found = (text, state = 'read') => ({ state, text });
const delivery = (stateMap) => json({ schema: 'tenant.v1', tracker: { provider: 'github', stateMap } });

describe('reading tracker.json', () => {
  test('its own two keys, and nothing of another reader', () => {
    assert.deepEqual(readMap(FILE), { state: 'read', map: { 'to-do': 'Todo', 'in-development': 'In Progress', done: 'Done' }, others: { 'On Hold': 'stopped' } });
    assert.equal(readMap(json({ provider: 'github', stateMap: { Todo: 'ready' } })).state, 'absent');
    assert.equal(readMap(null).state, 'absent');
  });
  test('a file that cannot be read this way is damaged, never empty', () => {
    for (const text of ['{', '[]', json({ stepStates: [] }), json({ stepStates: { 'to-do': 3 } }), json({ stepStates: {}, otherStates: { x: 'nowhere' } }), json({ stepStates: { nothing: 'x' } })]) {
      assert.equal(readMap(text).state, 'damaged', text);
    }
  });
});

describe('the state of a step, for who writes it (W2)', () => {
  test('from the main branch, and "not matched" where nothing says', () => {
    const maps = mapsOf({ found: found(FILE), delivery: null });
    assert.deepEqual([maps.state, maps.source, stateFor(maps, 'done'), stateFor(maps, 'merged')], ['known', 'tracker', 'Done', null]);
    assert.equal(stateFor(maps, '__proto__'), null);
  });
  test('a file that was not read is not an empty map', () => {
    for (const state of ['not-fetched', 'link', 'unreadable', 'no-main-branch']) assert.equal(mapsOf({ found: found(null, state), delivery: null }).state, 'unreadable', state);
    assert.equal(mapsOf({ found: found('{'), delivery: null }).state, 'unreadable');
  });
  test('the delivery file only when tracker.json says nothing, and only where one state can be meant', () => {
    const old = delivery({ Todo: 'ready', Backlog: 'planned', Doing: 'in-progress', Shipped: 'done', Later: 'nonsense' });
    const maps = mapsOf({ found: found(null, 'absent'), delivery: old });
    assert.deepEqual([maps.source, stateFor(maps, 'to-do'), stateFor(maps, 'in-development'), stateFor(maps, 'done')], ['delivery', null, 'Doing', 'Shipped']);
    assert.deepEqual(wordsFor(maps, 'Doing'), ['in_analysis', 'in_development']);
    assert.equal(wordsFor(maps, 'Later'), null);
    assert.equal(mapsOf({ found: found(FILE), delivery: old }).source, 'tracker');
  });
  test('a disagreement of the two files is told', () => {
    const maps = mapsOf({ found: found(FILE), delivery: delivery({ Done: 'cancelled', Todo: 'ready', 'In Progress': 'in-progress' }) });
    assert.deepEqual(maps.disagreements, [{ state: 'Done', delivery: 'cancelled', steps: ['done'] }]);
  });
  test('a delivery file that is not one gives nothing', () => {
    for (const text of [null, '{', '[]', json({ tracker: { stateMap: 'x' } })]) assert.deepEqual(deliveryMapIn(text), {});
  });
});

describe('the words of the framework for a state of the platform', () => {
  test('each step is found again by the rule that works out where a task is', () => {
    for (const step of STEPS) {
      const maps = mapsOf({ found: found(json({ stepStates: { [step]: 'X' } })), delivery: null });
      const task = { key: '1', source: { provider: 'github' }, fields: { state: { read: 'X' }, assignees: { read: [] }, title: { read: 't' } } };
      const answer = stepOf({ task, mapped: wordsFor(maps, 'X'), analysis: null, approvals: null, taskNow: null, delivery: null, run: null, me: null, unread: [] });
      assert.equal(answer.step, step);
    }
  });
  test('a state that matches nothing is nothing', () => {
    assert.equal(wordsFor(mapsOf({ found: found(FILE), delivery: null }), 'Blah'), null);
  });
});

describe('what the page proposes and writes', () => {
  test('the three options of a new board, by their names', () => {
    const map = proposalFor(['Todo', 'In Progress', 'Done']);
    assert.deepEqual([map['to-do'], map['in-analysis'], map['going-out'], map.done, map.stopped, map.cancelled], ['Todo', 'In Progress', 'In Progress', 'Done', 'In Progress', 'Done']);
  });
  test('names that say nothing get no step', () => {
    assert.deepEqual(proposalFor(['Boh', 'Forse']), {});
  });
  test('the states without a step', () => {
    assert.deepEqual(leftOut(['Todo', 'Boh', 'On Hold'], { 'to-do': 'Todo' }, { 'On Hold': 'stopped' }), ['Boh']);
  });
  test('what the window sends is taken only for steps and states that exist', () => {
    const options = ['Todo', 'Boh'];
    assert.deepEqual(chosenOf({ map: { 'to-do': 'Todo', done: '' }, others: { Boh: 'stopped' } }, options), { map: { 'to-do': 'Todo' }, others: { Boh: 'stopped' } });
    for (const sent of [{ map: { nope: 'Todo' } }, { map: { done: 'Gone' } }, { others: { Gone: 'done' } }, { others: { Boh: 'nope' } }, { map: 3 }, null]) assert.equal(chosenOf(sent, options), null);
  });
  test('a new file, ended by a new line', () => {
    assert.equal(nextText(null, { map: { 'to-do': 'Todo' }, others: {} }), '{\n  "provider": "github",\n  "stepStates": {\n    "to-do": "Todo"\n  }\n}\n');
  });
  test('the provider that another tool wrote stays', () => {
    assert.match(nextText('{\n  "provider": "jira"\n}\n', { map: { done: 'Done' }, others: {} }), /"provider": "jira"/);
  });
  test('what else is in the file stays as it is', () => {
    const before = '{\n  // ours\n  "provider": "github",\n  "stateMap": { "Todo": "ready" },\n  "stepStates": { "to-do": "Todo", "done": "Done" }\n}\n';
    const next = nextText(before, { map: { 'to-do': 'New', merged: 'Done' }, others: { Boh: 'stopped' } });
    assert.match(next, /\/\/ ours\n {2}"provider": "github",\n {2}"stateMap": \{ "Todo": "ready" \},/);
    assert.deepEqual(readMap(next), { state: 'read', map: { 'to-do': 'New', merged: 'Done' }, others: { Boh: 'stopped' } });
    assert.equal(readMap(nextText(next, { map: {}, others: {} })).state, 'read');
    assert.doesNotMatch(nextText(next, { map: {}, others: {} }), /otherStates/);
  });
});
