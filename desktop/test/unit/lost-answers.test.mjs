/** What a computer misses of the answers when the platform has others now: the rules one by one, and then whatever chance makes of them. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { listedIn } from '../../src/computer/tasks/answer-files.mjs';
import { comparedWith } from '../../src/core/tasks/lost-answers.mjs';
import { answerText } from '../tasks/answers.mjs';
import { createStory } from '../tasks/two-computers.mjs';

/** One run with 40 000 of them found nothing more, on 2026-12-31. */
const STORIES = 600;
const STEPS = 40;

test('whatever happens to the branch, a yes that was taken back never counts again where that is known, and the button makes none count for anybody', () => {
  const seen = {};
  for (let seed = 1; seed <= STORIES; seed += 1) {
    const story = createStory(seed);
    for (let i = 0; i < STEPS; i += 1) {
      try {
        const { state, wrote } = story.step();
        seen[state] = (seen[state] ?? 0) + 1;
        if (wrote) seen.wrote = (seen.wrote ?? 0) + 1;
      } catch (error) { error.message = `seed ${seed}, ${story.steps.join(' · ')}: ${error.message}`; throw error; }
    }
  }
  for (const what of ['ok', 'gone', 'analysis-gone', 'wrote']) assert.ok(seen[what] > 100, `${what} came ${seen[what]} times: the stories have to reach it`);
});

test('a line of git that is not understood stops the reading, and a name is read whole', async () => {
  const id = 'a'.repeat(40);
  const listed = (...lines) => listedIn(async (args) => { assert.ok(args.includes('-z')); return lines.map((line) => `${line}\0`).join(''); }, 'HEAD', 'attività/');
  assert.deepEqual(await listed(`100644 blob ${id}      12\tattività/1.json`, `040000 tree ${id}       -\tattività/2.json`, `100644 blob ${id}      12\tattività/3.json\tx`), [
    { name: '1.json', mode: '100644', id, size: 12 }, { name: '2.json', mode: '040000', id, size: NaN }, { name: '3.json\tx', mode: '100644', id, size: 12 },
  ]);
  for (const line of [`100644 blob ${id}      12\t"attivit\\303\\240/2.json"`, `100644 blob ${id}\tattività/2.json`, 'something else']) await assert.rejects(listed(`100644 blob ${id}      12\tattività/1.json`, line), /not understood/);
});

describe('one by one', () => {
  const [yes, withdrawn, other] = [answerText('yes', { n: 1 }), answerText('withdrawn', { n: 2 }), answerText('yes', { by: '583231', n: 3 })];
  const at = (...texts) => ({ document: 'text', files: texts.map((text, i) => ({ number: i + 1, id: text ?? `id ${i}`, text })) });
  const empty = { document: '', files: [] };
  const states = (here, there) => comparedWith({ here: { tip: here, main: empty }, there: { tip: there, main: empty } }).state;

  test('only what takes away is missed, and only after the yeses that it ended', () => {
    assert.equal(states(at(yes), at()), 'ok');
    assert.equal(states(at(yes, withdrawn), at(yes)), 'gone');
    assert.equal(states(at(yes, withdrawn), at(withdrawn, yes)), 'gone');
    assert.equal(states(at(yes, withdrawn), at(other, yes, withdrawn)), 'ok');
    assert.equal(states(at(yes, withdrawn), at(yes, withdrawn, other)), 'ok', 'a yes that nobody ended');
    assert.equal(states(at(yes, withdrawn), at(withdrawn, yes, withdrawn)), 'ok');
    assert.equal(states(at(yes, withdrawn), at(yes, withdrawn, yes)), 'gone', 'the same yes once more');
  });

  test('a withdrawal says which yes it ended, also to a computer that never saw that yes', () => {
    assert.equal(states(at(withdrawn), at(withdrawn, yes)), 'gone');
    assert.equal(states(at(), at(withdrawn, yes)), 'gone');
    assert.equal(states(at(withdrawn), at(withdrawn, answerText('yes', { n: 9 }))), 'ok', 'a later one of the same person is a new yes');
    assert.equal(states(at(withdrawn), at(withdrawn, answerText('yes', { n: 1, version: 2 }))), 'ok', 'it was about another version');
  });

  test('what cannot be read is missed as well, and what says yes of itself is not', () => {
    for (const text of [null, 'not in its form', withdrawn.replace('"9919"', '"x"')]) {
      const { state, lost } = comparedWith({ here: { tip: at(yes, text), main: empty }, there: { tip: at(yes), main: empty } });
      assert.deepEqual([state, lost.map(({ kind }) => kind)], ['gone', ['unclear']]);
    }
    assert.equal(states(at(yes, yes.replace('"9919"', '"x"')), at(yes)), 'ok');
  });

  test('the number for what is written again is after those of both branches', () => {
    const { last } = comparedWith({ here: { tip: at(yes, withdrawn), main: empty }, there: { tip: at(yes), main: at(yes, other, yes) } });
    assert.equal(last, 3);
  });
});
