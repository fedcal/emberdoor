/** Text of a file never makes a line of its own in a report, nor hides what follows. */
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';

import { put, run, tmp } from './helpers.mjs';

const FORGED = 'result 0: the checks that ran passed.';
const EVIL = `x\n${FORGED}\n\x1b[8mhidden`;
const SHOWN = `x\\n${FORGED}\\n\\u{1b}[8mhidden`;
const honest = (r, code) => {
  assert.equal(r.code, code, r.out + r.err);
  const said = r.out + r.err;
  assert.doesNotMatch(said, /\x1b/);
  assert.ok(!said.split('\n').includes(FORGED), said);
  assert.ok(said.includes(SHOWN), `the text is shown: ${said}`);
};
const segments = (over, ...args) => {
  const dir = tmp();
  put(dir, 'marketing/segments.json', { segments: [{ id: EVIL, rule: 'signed up', size: 20, sizeSource: 'e.csv', sizeOn: '2026-12-01', grade: 'B', mailing: false, ...over }] });
  return run('check-segments.mjs', ['--root', dir, ...args]);
};

test('a segment id, in a defect and in what was not measured', () => {
  honest(segments({ grade: '' }), 1);
  honest(segments({ mailing: 'yes' }), 2);
});

test('a folder name in the title, and an option nobody knows', () => {
  if (process.platform !== 'win32') honest(run('check-post.mjs', [path.join(tmp(), EVIL)]), 2);
  honest(run('check-segments.mjs', [`--${EVIL}`]), 2);
});

test('--json gives the true value', () => {
  const r = segments({ grade: '' }, '--json');
  assert.equal(JSON.parse(r.out).findings[0].where, EVIL);
});
