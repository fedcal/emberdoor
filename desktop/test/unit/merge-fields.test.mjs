/** Two sides of one task (slice W4): what changed here, what changed on the platform, and what a person chose. Everything is invented. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { keptWith } from '../../src/core/tasks/github-task.mjs';
import { arrived, changedThere, chosen, dropped, namesAt, problemOfOwn, sideOf, written } from '../../src/core/tasks/merge-fields.mjs';
import { problemsOf } from '../../src/core/tasks/task.mjs';
import { taskFrom } from '../tasks/platform.mjs';

/** Three values of each kind of field: what was there, what the person wrote, what somebody else wrote. */
const VALUES = {
  title: ['Export', 'Export a month', 'Export a day'], text: ['', 'By hand', 'By phone'], state: ['Todo', 'Done', 'In Progress'],
  assignees: [['1'], ['1', '2'], []], labels: [['desk'], ['desk', 'phone'], ['phone']], conditions: [['One line'], ['One line', 'One line'], ['Two lines']],
  priority: ['High', 'Low', 'Medium'], milestone: ['1.0', '1.1', '2.0'], kind: ['Story', 'Bug', 'Task'],
};
const withField = (name, value, more = {}) => taskFrom({ sourceId: '70', [name]: value, ...more });
const there = (task, name, value) => ({ ...task, fields: { ...task.fields, [name]: { read: value } } });
const whole = (task) => { assert.deepEqual(problemsOf(task), []); return task; };

describe('every pair of changed and unchanged, for each kind of field', () => {
  for (const [name, [was, mine, theirs]] of Object.entries(VALUES)) {
    const before = withField(name, was);
    const mineToo = whole(written(before, name, mine));
    const pairs = [
      ['nobody changed it', before, was, null, { read: was }],
      ['only they did', before, theirs, null, { read: theirs }],
      ['only the person did', mineToo, was, 'to-send', { read: was, base: was, mine }],
      ['both did, and not in the same way', mineToo, theirs, 'conflict', { read: theirs, base: was, mine }],
      ['both did the same', mineToo, mine, null, { read: mine }],
    ];
    for (const [say, here, now, side, field] of pairs) {
      test(`${name}: ${say}`, () => {
        const after = whole(keptWith(here, there(before, name, now)));
        assert.deepEqual([sideOf(after.fields[name]), after.fields[name]], [side, field]);
      });
    }
  }
});

test('the same change on both sides leaves nothing behind that would look like a conflict later', () => {
  const agreed = keptWith(written(withField('title', 'A'), 'title', 'B'), withField('title', 'B'));
  assert.equal(sideOf(keptWith(agreed, withField('title', 'C')).fields.title), null, 'a colleague changed it after both had agreed');
});

test('people and labels in another order are the same ones, and conditions in another order are not', () => {
  for (const [name, side] of [['assignees', null], ['labels', null], ['conditions', 'conflict']]) {
    const here = written(withField(name, ['1']), name, ['1', '2']);
    assert.equal(sideOf(keptWith(here, withField(name, ['2', '1'])).fields[name]), side, name);
  }
  const waits = written(withField('labels', ['1', '2']), 'labels', ['3']);
  assert.equal(sideOf(keptWith(waits, withField('labels', ['2', '1'])).fields.labels), 'to-send', 'nobody changed them there');
  assert.equal(sideOf(keptWith(waits, withField('labels', ['1', '1'])).fields.labels), 'conflict');
});

test('a value that nobody could read is not known: it is never a choice, and never "they emptied it"', () => {
  const here = written(withField('title', 'A'), 'title', 'B');
  const after = whole(keptWith(here, there(here, 'title', null)));
  assert.equal(sideOf(after.fields.title), 'not-known');
  assert.deepEqual([namesAt(after, 'conflict'), namesAt(after, 'to-send'), namesAt(after, 'not-known')], [[], [], ['title']]);
  assert.deepEqual(changedThere(here, after), [{ name: 'title', before: 'A', now: null }]);
});

test('writing keeps what was there when the person began, and writing the old value again leaves no change', () => {
  const first = written(withField('title', 'A'), 'title', 'B');
  const met = keptWith(first, withField('title', 'C'));
  assert.deepEqual(written(met, 'title', 'D').fields.title, { read: 'C', base: 'A', mine: 'D' }, 'writing more does not settle a conflict');
  assert.deepEqual(written(first, 'title', 'A').fields.title, { read: 'A' });
  assert.deepEqual(first.fields.title, { read: 'A', base: 'A', mine: 'B' }, 'the one that was given stays as it was');
});

test('changes to different fields are both kept, and nobody is asked', () => {
  const here = written(withField('title', 'A'), 'title', 'B');
  const after = keptWith(here, withField('title', 'A', { labels: ['phone'] }));
  assert.deepEqual([namesAt(after, 'conflict'), namesAt(after, 'to-send'), changedThere(here, after)], [[], ['title'], [{ name: 'labels', before: null, now: ['phone'] }]]);
});

describe('a choice', () => {
  const met = () => { const here = written(written(withField('title', 'A', { text: 'x' }), 'title', 'B'), 'text', 'y'); return keptWith(here, withField('title', 'C', { text: 'z' })); };
  const pick = (task, name, keep, own) => ({ name, keep, seen: task.fields[name], ...(own === undefined ? {} : { own }) });

  test('mine is to be sent, theirs leaves nothing to send, and both texts are told for the history', () => {
    const task = met();
    const answer = chosen(task, [pick(task, 'title', 'mine'), pick(task, 'text', 'theirs')]);
    assert.equal(answer.state, 'chosen');
    assert.deepEqual([answer.task.fields.title, answer.task.fields.text], [{ read: 'C', base: 'C', mine: 'B' }, { read: 'z' }]);
    assert.deepEqual(answer.told, [
      { field: 'title', keep: 'mine', base: 'A', mine: 'B', theirs: 'C', chosen: 'B' }, { field: 'text', keep: 'theirs', base: 'x', mine: 'y', theirs: 'z', chosen: 'z' },
    ]);
    assert.deepEqual([namesAt(whole(answer.task), 'conflict'), namesAt(answer.task, 'to-send')], [[], ['title']]);
  });

  test('a third text takes the place of both, and one equal to theirs leaves nothing to send', () => {
    const task = met();
    const { task: next } = chosen(task, [pick(task, 'title', 'own', ' D '), pick(task, 'text', 'own', 'z')]);
    assert.deepEqual([next.fields.title, next.fields.text], [{ read: 'C', base: 'C', mine: 'D' }, { read: 'z' }]);
  });

  test('a field without a choice stops all of them', () => {
    const task = met();
    assert.deepEqual(chosen(task, [pick(task, 'title', 'mine')]), { state: 'missing', names: ['text'] });
    assert.deepEqual(chosen(task, []), { state: 'missing', names: ['title', 'text'] });
    assert.deepEqual(chosen(task, [pick(task, 'title', 'mine'), pick(task, 'text', 'own', '  ')]), { state: 'missing', names: ['text'] });
    assert.deepEqual(chosen(task, [pick(task, 'title', 'both'), pick(task, 'text', 'mine')]), { state: 'missing', names: ['title'] });
  });

  test('a value that moved after it was shown stops all of them, whichever side moved', () => {
    const task = met();
    const picks = [pick(task, 'title', 'mine'), pick(task, 'text', 'theirs')];
    assert.deepEqual(chosen(keptWith(task, withField('title', 'E', { text: 'z' })), picks), { state: 'changed', names: ['title'] });
    assert.deepEqual(chosen(written(task, 'text', 'w'), picks), { state: 'changed', names: ['text'] });
    assert.deepEqual(chosen(keptWith(task, withField('title', 'B', { text: 'z' })), picks), { state: 'changed', names: ['title'] }, 'also when there is nothing to choose any more');
  });

  test('a text that the platform would not take is refused before anything is kept', () => {
    const task = met();
    const own = (name, text) => chosen(task, [pick(task, name, 'own', text), pick(task, name === 'title' ? 'text' : 'title', 'mine')]);
    assert.deepEqual(own('title', 'two\nlines'), { state: 'wrong', problems: { title: 'signs' } });
    assert.deepEqual(own('title', 'x'.repeat(257)), { state: 'wrong', problems: { title: 'long' } });
    assert.deepEqual(own('text', 'x'.repeat(30_001)), { state: 'wrong', problems: { text: 'long' } });
    assert.deepEqual(own('text', 'a\u0007'), { state: 'wrong', problems: { text: 'signs' } });
    assert.equal(own('text', 'two\nlines').state, 'chosen');
    assert.equal(problemOfOwn('title', 'Export'), null);
  });

  test('only a title and a text can be written anew: of a list or a state one of the two sides is kept', () => {
    const task = keptWith(written(withField('labels', ['a']), 'labels', ['b']), withField('labels', ['c']));
    assert.deepEqual(chosen(task, [pick(task, 'labels', 'own', 'd')]), { state: 'missing', names: ['labels'] });
    assert.equal(chosen(task, [pick(task, 'labels', 'mine')]).state, 'chosen');
  });

  test('two conditions with the same words are two, and a name stays with its account', () => {
    const start = withField('assignees', ['1'], { conditions: ['Same'], names: { 1: 'Maria Bianchi' } });
    const twice = keptWith(written(start, 'conditions', ['Same', 'Same']), withField('assignees', ['2'], { conditions: ['Other'], names: { 2: 'Maria Bianchi' } }));
    const { task } = chosen(twice, [pick(twice, 'conditions', 'mine')]);
    assert.deepEqual(whole(task).fields.conditions.mine, ['Same', 'Same']);
    assert.deepEqual(task.names, { 2: 'Maria Bianchi' });
    const people = keptWith(written(start, 'assignees', ['1', '2']), { ...withField('assignees', ['3'], { names: { 3: 'Maria Bianchi' } }) });
    const theirs = chosen(people, [pick(people, 'assignees', 'theirs')]);
    assert.deepEqual(whole(theirs.task).names, { 3: 'Maria Bianchi' }, 'whoever is no longer in the task has no name in it');
  });
});

test('what arrived on the platform is what is read there, and what the person wrote meanwhile stays to be sent', () => {
  const task = written(written(withField('title', 'A'), 'title', 'B'), 'text', 'new');
  const after = whole(arrived(task, { title: 'B' }));
  assert.deepEqual([after.fields.title, namesAt(after, 'to-send')], [{ read: 'B' }, ['text']]);
  const more = arrived(written(task, 'title', 'C'), { title: 'B' });
  assert.deepEqual(more.fields.title, { read: 'B', base: 'B', mine: 'C' });
});

test('a change that is thrown away leaves what the platform has, and tells what it was', () => {
  const task = written(written(withField('title', 'A'), 'title', 'B'), 'text', 'new');
  const { task: after, told } = dropped(task, 'title');
  assert.deepEqual([after.fields.title, namesAt(after, 'to-send')], [{ read: 'A' }, ['text']]);
  assert.deepEqual(told, { field: 'title', keep: 'theirs', base: 'A', mine: 'B', theirs: 'A', chosen: 'A' });
});
