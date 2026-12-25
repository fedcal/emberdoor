/**
 * The form on the delivery file in the real app: the real window, bridge, dialog of the system and disk. The window's own
 * way to the computer's side is used, not a screen, so it holds whatever the screens look like.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DELIVERY_FILE } from '../../src/core/delivery-file.mjs';
import { launch } from './launch.mjs';
import { NO_STAND_IN } from './start.mjs';

const HAND = await readFile(new URL('../delivery.hand.jsonc', import.meta.url), 'utf8');
const [CANCEL, WRITE] = [0, 1];

describe('the delivery file of a project', () => {
  let s;
  let file;
  const ask = (name, input) => s.script(`window.emberdoor.ask(${JSON.stringify(name)}, ${JSON.stringify(input)})`);
  const choose = async (folder) => { await s.chooseFolder(folder); return (await ask('project.choose')).data.path; };
  /** Reads the file, changes one name, and gives back the request that would write it. */
  async function reviewed(project) {
    const { data: form } = await ask('config.open', { project });
    const { data } = await ask('config.review', { project, draft: { ...form.draft, tenant: 'cards' } });
    assert.equal(data.outcome, 'shown');
    return { project, id: data.review.id };
  }

  before(async () => {
    s = await launch();
    file = path.join(s.project, DELIVERY_FILE);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, HAND);
  });
  after(() => s?.close());

  test('a file written by hand opens; no is no, and leaves every byte', async () => {
    const project = await choose(s.project);
    const request = await reviewed(project);
    await s.answerDialogs(CANCEL);
    assert.deepEqual(await ask('config.write', request), { ok: true, data: { outcome: 'cancelled' } });
    const { message, detail, buttons, defaultId, cancelId } = await s.asked();
    assert.match(message, /payments/);
    assert.ok(detail.includes(DELIVERY_FILE.split('/').at(-1)) && buttons.length === 2);
    assert.deepEqual([defaultId, cancelId], [CANCEL, CANCEL]);
    assert.equal(await readFile(file, 'utf8'), HAND);
  });

  test('another folder chosen after the difference: refused, with no question, and neither file is touched', async () => {
    const other = path.join(s.home, 'other');
    await mkdir(path.join(other, path.dirname(DELIVERY_FILE)), { recursive: true });
    await writeFile(path.join(other, DELIVERY_FILE), HAND);
    const request = await reviewed(await choose(s.project));
    await s.app.evaluate(() => { globalThis.asked = null; });
    await s.answerDialogs(WRITE);
    const second = await choose(other);
    assert.equal((await ask('config.write', request)).error, 'other-project');
    assert.equal((await ask('config.write', { ...request, project: second })).error, 'not-reviewed');
    assert.equal(await s.asked(), null);
    for (const one of [file, path.join(other, DELIVERY_FILE)]) assert.equal(await readFile(one, 'utf8'), HAND);
  });

  test('yes writes the change and nothing else, though this plugin cannot check the file and says so', async () => {
    const project = await choose(s.project);
    await s.answerDialogs(WRITE);
    const { data } = await ask('config.write', await reviewed(project));
    assert.deepEqual([data.outcome, data.form.draft.tenant], ['written', 'cards']);
    assert.equal(await readFile(file, 'utf8'), HAND.replace('"payments"', '"cards"'));
    assert.deepEqual(await readdir(path.dirname(file)), [path.basename(file)], 'nothing is left beside it');
    // On Windows the plugin itself is not known, because the stand-in for Claude Code cannot be asked.
    assert.deepEqual(await ask('config.check', { project }), { ok: true, data: { verdict: 'not-checked', reason: NO_STAND_IN ? 'cannot-ask' : 'no-check', count: 0 } });
  });
});
