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

test('with a defect and something not measured the code is 1, and the report says what was not measured', () => {
  const r = segments({ grade: '', mailing: 'yes' });
  assert.equal(r.code, 1, r.out + r.err);
  assert.match(r.out, /^ {2}DEFECT /m);
  assert.match(r.out, /^ {2}UNMEASURED /m);
});

test('check-subtitles: a long list of words is split, and none is left out', () => {
  const dir = tmp();
  const words = Array.from({ length: 600 }, (_, i) => `parola${'abcdefghij'[i % 10]}${'abcdefghij'[Math.floor(i / 10) % 10]}${'abcdefghij'[Math.floor(i / 100)]}`);
  const srt = put(dir, 'a.srt', '1\n00:00:01,000 --> 00:00:03,000\nciao\n');
  const script = put(dir, 's.txt', `ciao ${words.join(' ')}`);
  const r = run('check-subtitles.mjs', [srt, '--language', 'en', '--script', script]);
  assert.equal(r.code, 0, r.out + r.err);
  assert.deepEqual(words.filter((w) => !r.out.includes(w)), []);
  assert.match(r.out, /600 words in the script and not in the subtitles \(1 of \d\)/);
  assert.ok(!r.out.includes(' … '), 'nothing is cut');
});
