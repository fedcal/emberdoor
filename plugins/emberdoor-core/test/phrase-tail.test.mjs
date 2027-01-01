// M94: beside a phrase the gate reads the transcript from its end, and never the whole of a long one.
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { linesFromEnd } from '../lib/tail-lines.mjs';
import { refusedPhrase, PHRASE_BYTES } from '../lib/verify-phrase.mjs';
import { tempDir, cleanUp } from './gate-harness.mjs';

after(cleanUp);
const MB = 2 ** 20;
const line = (o) => `${JSON.stringify(o)}\n`;
const asks = line({ message: { role: 'user', content: 'go on' } });
const runs = (id, command, bad = false) => line({ message: { role: 'assistant', content: [{ type: 'tool_use', id, name: 'Bash', input: { command } }] } })
  + line({ message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, is_error: bad, content: 'ok' }] } });
const pads = (bytes) => line({ message: { role: 'assistant', content: [{ type: 'text', text: 'x'.repeat(bytes) }] } });
const file = (...parts) => { const f = path.join(tempDir(), 't.jsonl'); fs.writeFileSync(f, parts.join('')); return f; };
const refused = (transcript) => refusedPhrase({ last_assistant_message: 'All tests pass.', transcript_path: transcript }) !== null;

/** `{ value, bytes }`: what `fn` gives, and the bytes it read from files. */
function measured(fn) {
  const { readSync, readFileSync } = fs;
  let bytes = 0;
  fs.readSync = (...a) => { const n = readSync(...a); bytes += n; return n; };
  fs.readFileSync = (...a) => { const r = readFileSync(...a); bytes += Buffer.byteLength(r); return r; };
  try { const value = fn(); return { value, bytes }; } finally { Object.assign(fs, { readSync, readFileSync }); }
}

describe('lines from the end', () => {
  test('the same lines as the whole text split, last first, whatever the length of the lines', () => {
    for (const text of ['', '\n', 'a', 'a\n', '\n\na\n\nbb', 'à\n€uro\n', `${'é'.repeat(70_000)}\nend`, `s\n${'x'.repeat(200_000)}\n${'y'.repeat(65_535)}\n`]) {
      const f = file(text);
      assert.deepEqual([...linesFromEnd(f, { maxLines: 1000, maxBytes: MB })], text.split('\n').reverse(), JSON.stringify(text.slice(0, 20)));
      assert.deepEqual([...linesFromEnd(f, { maxLines: 2, maxBytes: MB })], text.split('\n').slice(-2).reverse());
    }
  });
  test('beyond the limit of bytes nothing is read, and a line cut by it is not given', () => {
    const f = file('first\n', `${'x'.repeat(300_000)}\n`, 'last');
    const { value, bytes } = measured(() => [...linesFromEnd(f, { maxLines: 10, maxBytes: 100_000 })]);
    assert.deepEqual(value, ['last']);
    assert.ok(bytes <= 100_000);
  });
});

describe('the phrase gate on a 20 MB transcript', () => {
  const before = (asks + runs('old', `echo ${'x'.repeat(2_000)}`)).repeat(9_000); // about 20 MB of earlier turns
  const long = (...turn) => file(before, ...turn);
  test('it answers as on the turn alone, from a small part of the file', () => {
    for (const [turn, answer] of [[[asks, runs('a', 'npm test')], false], [[asks, runs('a', 'npm test', true)], true], [[asks, runs('a', 'ls')], true]]) {
      const f = long(...turn);
      assert.ok(fs.statSync(f).size > 18 * MB);
      const { value, bytes } = measured(() => refused(f));
      assert.equal(value, answer);
      assert.equal(refused(file(...turn)), answer);
      assert.ok(bytes <= 128 * 1024, `${bytes} bytes read`);
    }
  });
  test('one turn of more than the limit: no more than the limit is read, and a check behind it is not credited', () => {
    const f = file(asks, runs('a', 'npm test'), pads(PHRASE_BYTES + MB));
    const { value, bytes } = measured(() => refused(f));
    assert.equal(value, true, 'the gate may only be stricter than 0.3.5');
    assert.ok(bytes <= PHRASE_BYTES);
    assert.equal(refused(file(asks, runs('a', 'npm test'), pads(5 * MB))), false, 'a large output inside the limit changes nothing');
  });
  test('processor time: at the median within 2 ms of a turn of 50 lines', () => {
    const turn = [asks, ...Array.from({ length: 24 }, (_, i) => runs(`t${i}`, `ls ${i}`))];
    const files = [file(...turn), long(...turn)];
    const used = [[], []];
    for (let i = 0; i < 41; i += 1) files.forEach((f, k) => { const from = process.cpuUsage(); refused(f); const { user, system } = process.cpuUsage(from); used[k].push((user + system) / 1000); });
    const [short, big] = used.map((u) => u.sort((a, b) => a - b)[20]);
    assert.ok(big - short < 2, `${big.toFixed(2)} ms against ${short.toFixed(2)} ms`);
  });
});
