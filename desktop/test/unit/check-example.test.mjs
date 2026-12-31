/** A build for others holds nothing invented outside the example project. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXAMPLE, invented, outsideTheExample, refuseInvented } from '../../scripts/check-example.mjs';

const SRC = fileURLToPath(new URL('../../src/', import.meta.url));

async function copy(t, change) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-invented-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await cp(SRC, path.join(root, 'src'), { recursive: true, filter: (file) => path.basename(file) !== 'contributors.fixture.json' });
  for (const [name, text] of Object.entries(change)) {
    await mkdir(path.dirname(path.join(root, name)), { recursive: true });
    await writeFile(path.join(root, name), text);
  }
  return root;
}

test('what is invented is taken from the example and from the sample list', () => {
  for (const word of ['Bianca Neri', 'PAY-41', 'Refund a card payment', 'Example Person']) assert.ok(invented().includes(word), word);
});

test('the sources as they are packed hold nothing invented outside the example', async (t) => {
  const { read, wrong } = await outsideTheExample(await copy(t, {}));
  assert.deepEqual(wrong, []);
  assert.ok(read > 100, `${read} files read`);
  assert.deepEqual(EXAMPLE, ['src/core/demo-cycle.mjs']);
});

test('a person, a task, a result or a sample anywhere else stops the build, by name', async (t) => {
  const root = await copy(t, {
    'src/parts/x/words.mjs': "export default { en: { a: 'Ask Bianca Neri' } };",
    'build/window/app.js': 'const t="PAY-44";const u="Show the refund in the statement";',
    'src/data/more.json': '{"fixture":true}',
    'src/data/fine.json': '{"note":"PAY-4 and BiancaNeriana are other words"}',
  });
  await assert.rejects(refuseInvented(root), (error) => {
    const lines = error.message.split('\n').slice(1).map((line) => line.trim());
    assert.deepEqual(lines, [
      'build/window/app.js holds "PAY-44", which is invented',
      'build/window/app.js holds "Show the refund in the statement", which is invented',
      'src/data/more.json is a sample',
      'src/parts/x/words.mjs holds "Bianca Neri", which is invented',
    ]);
    return true;
  });
});

test('nothing to read is not a pass', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-invented-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await assert.rejects(refuseInvented(root), /nothing was measured/);
});
