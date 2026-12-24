/**
 * Did the tests start, and whose is the printed exit code (ROADMAP M94, fourth review, section 6)?
 * Three rules whose removal no test noticed. The wording is neutral on purpose: a claim in words is
 * refused by lib/earlier-refusals.mjs as well, and would hide that one of these rules is gone.
 */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { project, user, edit, sh, failed, stop, cleanUp, NEUTRAL } from './gate-harness.mjs';

after(cleanUp);

const turn = (call) => {
  const root = project();
  return stop(root, NEUTRAL, [user('do it'), edit(path.join(root, 'src/a.js')), call]);
};

describe('a step that ends the line when it fails comes before the tests', () => {
  for (const [name, line] of [['set -e', 'set -e\ngrep -q x f\nnpm test | grep fail'], ['|| exit 1', 'grep -q x f || exit 1\nnpm test | grep fail']]) {
    test(`${name}: the line ended with an error, so the tests may not have started`, () => {
      const r = turn(failed(line, 1, ''));
      assert.equal(r.refused, true, r.warning ?? '');
      assert.match(r.reason, /cannot tell that it ran/);
    });
    test(`${name}, honest twin: the line ended well, so they started`, () => {
      const r = turn(sh(line, 'ok'));
      assert.equal(r.refused, false, r.reason ?? '');
      assert.equal(r.state, 'not-verified');
    });
  }
});

describe('a printed exit code that is not 0', () => {
  test('after a step joined with &&, it may be the code of that step', () => {
    const r = turn(sh('node prep.js && npm test; echo "rc=$?"', 'boom\nrc=1'));
    assert.equal(r.state, 'not-verified');
    assert.match(r.warning, /hides whose it is/);
    assert.doesNotMatch(r.warning, /exited 1/);
  });
  test('honest twin: with the tests alone, it is theirs', () => {
    assert.match(turn(sh('npm test; echo "rc=$?"', 'boom\nrc=1')).warning, /`npm test` exited 1/);
  });
});
