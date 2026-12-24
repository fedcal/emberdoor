/**
 * The computer's side knows that another folder was chosen a moment before the page does. What the page asks for in that
 * moment is about the project on the page: it is refused, never done to the other one.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDemoCycle } from '../../src/core/demo-cycle.mjs';
import { emptyConfig } from '../../src/core/config.mjs';
import { createSession } from '../../src/core/session.mjs';
import { answer, createCommands } from '../../src/main/commands.mjs';
import { PARTS } from '../../src/parts/index.mjs';
import { testHost } from '../host.mjs';

/** The page is on alpha; `late` says that bravo was chosen and that the page has not heard of it yet. */
async function between(more = {}) {
  const did = [];
  const folders = ['/work/alpha', '/work/bravo'];
  const commands = await createCommands(PARTS, testHost({
    cycle: { read: createDemoCycle().read },
    chooseFolder: async () => folders.shift(),
    store: { load: async (p) => { did.push(['load', p]); return { state: 'new', config: emptyConfig() }; }, save: async (p) => { did.push(['save', p]); return { errors: [] }; } },
    ...more,
  }));
  let hold = null;
  const ask = async (name, input) => {
    const reply = await answer(commands[name], input, () => {});
    if (name === 'project.choose' && hold) await hold.promise;
    return reply;
  };
  const session = createSession({ ask, parts: PARTS });
  await session.start();
  await session.chooseProject();
  hold = Promise.withResolvers();
  const choosing = session.chooseProject();
  while (folders.length > 0) await new Promise(setImmediate);
  await new Promise(setImmediate);
  did.length = 0;
  return { session, commands, did, arrive: async () => { hold.resolve(); await choosing; } };
}

test('a save sent just after another folder was chosen is refused, and goes to neither project', async () => {
  const { session, did, arrive } = await between();
  assert.equal(session.getState().project.path, '/work/alpha', 'the page is still on the first');
  await session.save();
  assert.deepEqual(did, []);
  assert.equal(session.getState().status.key, 'error.other-project');
  await arrive();
  assert.equal(session.getState().project.path, '/work/bravo');
  did.length = 0;
  await session.save();
  assert.deepEqual(did, [['save', '/work/bravo']]);
});

test('a command about the configuration that does not say its project is refused', async () => {
  const { commands, did } = await between();
  for (const name of ['config.load', 'config.save']) for (const input of [undefined, {}, { project: null }, { project: '/work/alpha' }, { project: ['/work/bravo'] }, '/work/bravo']) {
    assert.deepEqual(await answer(commands[name], input, () => {}), { ok: false, error: 'other-project' }, `${name} ${JSON.stringify(input)}`);
  }
  assert.deepEqual(did, []);
  assert.equal((await answer(commands['config.load'], { project: '/work/bravo' }, () => {})).ok, true);
});
