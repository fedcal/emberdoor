/** The command that runs the unit tests in each state of the switches. Here it runs nothing real. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { readSwitches } from '../../src/core/switches.mjs';
import { runInEachState, STATES, stoppedBy } from '../../scripts/test-switches.mjs';

const textOf = (file) => readFile(new URL(file, import.meta.url), 'utf8');
async function folder(t) {
  const app = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-states-'));
  t.after(() => rm(app, { recursive: true, force: true }));
  return { app, choice: path.join(app, 'out', 'switches.json') };
}

test('the tests run with both switches off, with the tasks alone and with both, and nothing is left behind', async (t) => {
  const { app, choice } = await folder(t);
  const seen = [];
  const failed = await runInEachState(app, async () => {
    seen.push(readSwitches({ format: 1, tasks: true, engine: true }, JSON.parse(await readFile(choice, 'utf8'))));
    return seen.length !== 2;
  });
  assert.deepEqual(seen, [{ tasks: false, engine: false }, { tasks: true, engine: false }, { tasks: true, engine: true }], 'whatever the committed switches say');
  assert.deepEqual(failed, [STATES[1].name], 'one that fails does not stop the others, and is named');
  assert.equal(existsSync(choice), false);
});

test('a developer’s own choice is not touched, and what breaks half way leaves nothing', async (t) => {
  const { app, choice } = await folder(t);
  await assert.rejects(runInEachState(app, async () => { throw new Error('broken'); }), /broken/);
  assert.equal(existsSync(choice), false);
  await mkdir(path.dirname(choice), { recursive: true });
  await writeFile(choice, 'mine');
  let runs = 0;
  await assert.rejects(runInEachState(app, async () => { runs += 1; return true; }), /out\/switches\.json/);
  assert.deepEqual([runs, await readFile(choice, 'utf8')], [0, 'mine']);
});

test('Ctrl+C, a request to stop and a terminal that is closed end it, and the choice is taken away each time', async (t) => {
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    const { app, choice } = await folder(t);
    const system = new EventEmitter();
    const isStopped = stoppedBy(system);
    let runs = 0;
    const failed = await runInEachState(app, async () => {
      if (isStopped()) return false;
      runs += 1;
      assert.ok(existsSync(choice), 'the choice is there while the tests run');
      assert.equal(system.emit(signal), true, `${signal} is heard: a program that does not hear it ends at once, and leaves the file`);
      return false;
    });
    assert.deepEqual([runs, failed.length, existsSync(choice)], [1, STATES.length, false], signal);
  }
});

test('the command listens to the system itself, before it starts anything', async () => {
  assert.match(await textOf('../../scripts/test-switches.mjs'), /const isStopped = stoppedBy\(process\);\n +const others = .*\n +const failed = await runInEachState\(APP, async \(name\) => !isStopped\(\) && unitTests\(name\), others \? otherStates\(APP\) : STATES\);/);
});

test('the command runs every unit test, and so does each system in CI', async () => {
  assert.equal(JSON.parse(await textOf('../../package.json')).scripts['test:switches'], 'node scripts/test-switches.mjs');
  assert.match(await textOf('../../scripts/test-switches.mjs'), /'--test', 'test\/unit\/\*\.test\.mjs'/);
  assert.match(await textOf('../../../.github/workflows/desktop.yml'), /run: npm run test:coverage\n(?: +- name: .*\n) +run: npm run test:switches -- --others\n/);
  assert.match(await textOf('../../scripts/linux/check.sh'), /^rules\(\) \{.*npm run test:coverage; npm run test:switches -- --others; \}$/m);
});
