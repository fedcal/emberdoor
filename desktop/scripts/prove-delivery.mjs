/**
 * The delivery file, in the built app: a file written by hand opens with nothing lost, nothing is written before the
 * difference was shown and confirmed, and "no" leaves every byte. It uses the window's own way to the computer's side,
 * in a project of its own, so that the screens before it are not disturbed.
 */
import assert from 'node:assert/strict';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DELIVERY_FILE } from '../src/core/delivery-file.mjs';

const [CANCEL, WRITE] = [0, 1];

export async function proveDelivery(s) {
  const hand = await readFile(new URL('../test/delivery.hand.jsonc', import.meta.url), 'utf8');
  const project = path.join(s.home, 'by-hand');
  const file = path.join(project, DELIVERY_FILE);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, hand);
  const ask = async (name, input) => {
    const reply = await s.script(`window.emberdoor.ask(${JSON.stringify(name)}, ${JSON.stringify(input)})`);
    assert.ok(reply.ok, `${name}: ${reply.error}`);
    return reply.data;
  };
  const same = async (what) => assert.ok((await readFile(file, 'utf8')) === hand, what);

  await s.chooseFolder(project);
  await ask('project.choose');
  const form = await ask('config.open', { project });
  assert.deepEqual([form.state, form.errors], ['found', []], 'a file written by hand opens');
  assert.equal((await ask('config.review', { project, draft: form.draft })).outcome, 'nothing', 'opened and not changed, there is nothing to write');

  const { review } = await ask('config.review', { project, draft: { ...form.draft, tenant: 'cards' } });
  assert.deepEqual([review.added, review.removed, review.lost], [1, 1, []], 'the difference is the one line that changed');
  await same('showing the difference writes nothing');
  await s.answerDialogs(CANCEL);
  assert.equal((await ask('config.write', { project, id: review.id })).outcome, 'cancelled');
  await same('no leaves every byte');

  await s.answerDialogs(WRITE);
  assert.equal((await ask('config.write', { project, id: review.id })).outcome, 'written');
  assert.ok((await readFile(file, 'utf8')) === hand.replace('"payments"', '"cards"'), 'yes writes the change, and keeps every comment and field');
  assert.deepEqual(await readdir(path.dirname(file)), [path.basename(file)], 'nothing is left beside the file');
}
