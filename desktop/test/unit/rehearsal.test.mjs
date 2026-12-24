/** The rehearsal of scripts/rehearse-update.mjs, run for real, and its three exit codes. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CASES, rehearse } from '../../scripts/rehearse-update.mjs';

const quiet = () => {};

test('every case of the rehearsal goes as expected: 0', async () => {
  const said = [];
  assert.equal(await rehearse(CASES, (line) => said.push(line)), 0, said.join('\n'));
  assert.match(said.at(-1), new RegExp(`^${CASES.length} of ${CASES.length} cases measured, 0 not`));
});

test('a case that does not go as expected: 1, so the rehearsal can fail', async () => {
  assert.equal(await rehearse([{ name: 'a good update called damaged', reason: 'damaged' }], quiet), 1);
});

test('nothing measured: 2', async () => {
  assert.equal(await rehearse([], quiet), 2);
  assert.equal(await rehearse([{ name: 'a case that cannot be set up', server: { manifest: null }, options: null, get offline() { throw new Error('no'); } }], quiet), 2);
});
