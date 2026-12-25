/** A project comes from anywhere, and its file can hold 256 KiB of anything: no form of it may stop the app. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readDelivery } from '../../src/core/delivery-file.mjs';
import { openForm } from '../../src/core/delivery-form.mjs';
import { reviewOf } from '../../src/core/delivery-review.mjs';
import { readText, withoutComments } from '../../src/core/json-text.mjs';

const base = readFileSync(new URL('../delivery.fixture.json', import.meta.url), 'utf8');
const SIZE = 250_000;
/** Of the processor, not of the clock: a busy machine makes nothing slower here. */
const USUAL_MS = 2_000;
/**
 * A slow machine may need more than that. What must not be is a time that grows faster than the file: for a quarter of
 * the file it is a quarter when all is well, and a sixteenth when every part is read again for every other.
 */
const PART = 4;
const MOST_GROWTH = 8;
const MOST_MS = 10_000;
const filler = (size) => (piece) => piece.repeat(Math.floor(size / piece.length));
const withField = (key, value) => JSON.stringify({ ...JSON.parse(base), [key]: value });
const token = (i) => ['gh', 'p_', 'a8Kd03LmQz7Vb2Xn5Rt9', String(i).padStart(16, '0')].join('');

const filesOf = (size) => {
  const fill = filler(size);
  const some = (count) => Math.floor((count * size) / SIZE);
  return {
    'one long value': withField('x-note', fill('eyJ-')), 'one long key': withField(fill('eyJ-'), 1),
    'one long comment': `// ${fill('eyJ-')}\n${base}`, 'a comment on every line': `${fill('//a\n')}${base}`,
    'comments one after the other': `${fill('/**/')}${base}`, 'comments with spaces between': `${fill('/*a*/ ')}${base}`,
    'different comments': `${Array.from({ length: some(25_000) }, (_, i) => `//${i}\n`).join('')}${base}`,
    'empty lines': `${fill('\n')}${base}`, 'spaces at the end': `${base}${fill(' ')}`,
    'many keys': withField('x-all', Object.fromEntries(Array.from({ length: some(20_000) }, (_, i) => [`k${i}`, 1]))),
    'many items': withField('x-all', Array.from({ length: some(100_000) }, () => 1)),
    'many starts of an address': withField('x-note', fill('://')), 'a comment of words for a secret': `//${fill('key')}\n${base}`, 'a password and many spaces': `//password=1${fill(' ')}\n${base}`,
    'many credentials': withField('x-all', Array.from({ length: some(5_000) }, (_, i) => token(i))),
  };
};
const brokenOf = (size) => {
  const fill = filler(size);
  return { 'open strings': fill('"'), 'open braces': fill('{'), 'open lists': fill('['), 'open comments': fill('/*'), slashes: fill('/'), 'open keys': fill('{"a":') };
};

function timed(work) {
  const started = process.cpuUsage();
  const answer = work();
  const { user, system } = process.cpuUsage(started);
  return { answer, took: (user + system) / 1000 };
}
/** `work` is given the text; `part` makes the same kind of text, `PART` times shorter, and is asked only when it took long. */
function inTime(what, text, part, work, usual = USUAL_MS) {
  const { answer, took } = timed(() => work(text));
  if (took < usual) return answer;
  const short = timed(() => work(part())).took;
  assert.ok(took < MOST_MS && took < short * MOST_GROWTH, `${what}: ${Math.round(took)} ms, and ${Math.round(short)} ms for a file ${PART} times shorter`);
  return answer;
}

test('a time that grows faster than the file is found', () => {
  const spent = () => { const { user, system } = process.cpuUsage(); return (user + system) / 1000; };
  const spend = (ms) => { const until = spent() + ms; while (spent() < until); };
  assert.throws(() => inTime('grows', 4, () => 1, (n) => spend(n * n * 20), 100), /grows: \d+ ms, and \d+ ms for a file 4 times shorter/);
  inTime('is only slow', 4, () => 1, (n) => spend(n * 80), 100);
});

test('a file of the largest size opens, and its difference is shown, in a moment', () => {
  for (const [what, text] of Object.entries(filesOf(SIZE))) {
    const part = () => filesOf(SIZE / PART)[what];
    const form = inTime(`${what}, opened`, text, part, openForm);
    assert.equal(form.state, 'found', what);
    inTime(`${what}, on the page of the project`, text, part, readDelivery);
    for (const dropComments of [false, true]) {
      const { errors, next } = inTime(`${what}, shown`, text, part, (given) => reviewOf(given, { ...form.draft, tenant: 'other', dropComments }));
      if (errors.length === 0) assert.equal(JSON.parse(withoutComments(next).text).tenant, 'other', what);
      else assert.ok(errors.every(({ code }) => code === 'hidden-secret'), what);
    }
  }
});

test('a file of the largest size that is no JSON is refused in a moment', () => {
  for (const [what, text] of Object.entries(brokenOf(SIZE))) assert.equal(inTime(what, text, () => brokenOf(SIZE / PART)[what], openForm).state, 'unreadable', what);
});

test('the line of a comment, and of a key written twice, is the one where it is', () => {
  const text = '// one\n{\n  /* two\n three */ "a": 1, // four\r\n\n  "b": 2 // six\n}';
  assert.deepEqual(readText(text).comments.map(({ line }) => line), [1, 3, 4, 6]);
  assert.throws(() => readText('{\n"a": 1,\n\n"a": 2}'), { code: 'twice', line: 4 });
});
