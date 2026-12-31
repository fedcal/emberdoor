/**
 * While the example is open nothing is changed in a real project, whatever page asks: the main process decides it, in one place
 * (`createCommands`), because a page can be wrong. The example ends when it is closed, when a project is opened, and when
 * the window that showed it is gone.
 */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDelivery } from '../../src/computer/delivery-file.mjs';
import { createDeliveryWriter } from '../../src/computer/delivery-writer.mjs';
import { CommandError } from '../../src/core/command-error.mjs';
import { DELIVERY_FILE } from '../../src/core/delivery-file.mjs';
import { createDemoCycle } from '../../src/core/demo-cycle.mjs';
import { answer, createCommands } from '../../src/main/commands.mjs';
import { PARTS } from '../../src/parts/index.mjs';
import { testHost } from '../host.mjs';

const HAND = await readFile(new URL('../delivery.hand.jsonc', import.meta.url), 'utf8');
const REFUSED = { ok: false, error: 'example-open' };
const homes = [];
after(() => Promise.all(homes.map((home) => rm(home, { recursive: true, force: true }))));

/** A page that asks for whatever it likes, a real folder, and a person who says yes to everything. */
async function setup({ onQuestion = () => {}, read = createDemoCycle().read } = {}) {
  const home = await mkdtemp(path.join(os.tmpdir(), 'example-'));
  homes.push(home);
  const file = path.join(home, DELIVERY_FILE);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, HAND);
  const seen = { questions: 0, claude: 0, closed: [], chosen: home, doctor: 0 };
  const commands = await createCommands(PARTS, testHost({
    workbench: { ...testHost().workbench, doctor: async () => { seen.doctor += 1; return {}; } },
    cycle: { read: () => read() }, approvals: {}, delivery: createDelivery(), writer: createDeliveryWriter(),
    askToWrite: async () => { seen.questions += 1; await onQuestion(ask); return true; },
    openClaude: async () => { seen.claude += 1; return { outcome: 'opened' }; },
    chooseFolder: async () => seen.chosen, onClosed: (act) => { seen.closed.push(act); },
  }));
  const ask = (name, input) => answer(commands[name], input, (error) => { throw error; });
  const project = (await ask('project.choose')).data.path;
  /** The request that would write the file, for a difference that was shown. */
  const reviewed = async (tenant = 'cards') => {
    const { data } = await ask('config.open', { project });
    return { project, id: (await ask('config.review', { project, draft: { ...data.draft, tenant } })).data.review.id };
  };
  return { ask, project, reviewed, seen, text: () => readFile(file, 'utf8'), beside: () => readdir(path.dirname(file)) };
}

test('a page that asks anyway under the example writes nothing, is asked nothing, and starts nothing in the project', async () => {
  const s = await setup();
  const request = await s.reviewed();
  await s.ask('cycle.read');
  for (const [name, input] of [['config.write', request], ['project.startClaude'], ['project.doctor']]) assert.deepEqual(await s.ask(name, input), REFUSED, name);
  assert.deepEqual([s.seen.questions, s.seen.claude, s.seen.doctor, await s.text(), await s.beside()], [0, 0, 0, HAND, [path.basename(DELIVERY_FILE)]]);
  // Reviewing again under the example, and asking with the new difference, is no way around.
  assert.deepEqual(await s.ask('config.write', await s.reviewed()), REFUSED);
  assert.equal(await s.text(), HAND);
});

test('the example opened while the question is there: a yes writes nothing', async () => {
  const s = await setup({ onQuestion: (ask) => ask('cycle.read') });
  assert.deepEqual(await s.ask('config.write', await s.reviewed()), REFUSED);
  assert.deepEqual([s.seen.questions, await s.text()], [1, HAND]);
});

test('it ends when it is closed, when a project is opened, also the same one, and when its window is gone', async () => {
  const ways = {
    closed: (s) => s.ask('cycle.close'),
    'the same project': (s) => s.ask('project.choose'),
    'the question about the folder given up': (s) => { s.seen.chosen = null; return s.ask('project.choose'); },
    'the window gone': (s) => { for (const act of s.seen.closed) act(); },
  };
  for (const [name, end] of Object.entries(ways)) {
    const s = await setup();
    await s.ask('cycle.read');
    assert.deepEqual(await s.ask('config.write', await s.reviewed()), REFUSED, name);
    await end(s);
    assert.equal((await s.ask('config.write', await s.reviewed())).data.outcome, 'written', name);
    assert.equal(await s.text(), HAND.replace('"payments"', '"cards"'), name);
  }
});

test('a slow reading does not open again an example that was closed meanwhile, and a failed one leaves things as they were', async () => {
  let finish;
  const slow = await setup({ read: () => new Promise((resolve) => { finish = resolve; }) });
  const reading = slow.ask('cycle.read');
  assert.deepEqual(await slow.ask('config.write', await slow.reviewed()), REFUSED, 'from the moment it is asked for');
  await slow.ask('cycle.close');
  finish([]);
  await reading;
  assert.equal((await slow.ask('config.write', await slow.reviewed())).data.outcome, 'written');

  let fails = true;
  const s = await setup({ read: async () => { if (fails) throw new CommandError('unexpected'); return []; } });
  await s.ask('cycle.read');
  assert.equal((await s.ask('config.write', await s.reviewed())).data.outcome, 'written', 'no example was shown');
  fails = false;
  await s.ask('cycle.read');
  fails = true;
  await s.ask('cycle.read');
  assert.deepEqual(await s.ask('config.write', await s.reviewed('loans')), REFUSED, 'the page still shows the first one');
});

/** What can change a file is on this list, with where it writes. A new one has to say it, and one that gets a project goes through the rule. */
const WRITERS = {
  'computer/delivery-writer.mjs': 'the project', 'computer/files.mjs': 'the data of the app', 'computer/json-store.mjs': 'the data of the app',
  'computer/replace.mjs': 'where its caller says', 'computer/update/downloads.mjs': 'the data of the app', 'main/main.mjs': 'the data of the app',
  'main/ending.mjs': 'the data of the app: one file that is there while the app runs',
  // git also adds objects to the project and moves a branch there. That goes through the rule: writes-wired.test.mjs.
  'computer/tasks/git-own.mjs': 'a temporary folder of its own',
  'computer/tasks/project-file-writer.mjs': 'the project', 'computer/tasks/main-branch-file.mjs': 'a temporary folder of its own',
  'computer/tasks/delivery-record.mjs': 'a temporary folder of its own',
  'computer/tasks/latest-branches.mjs': 'a temporary folder of its own',
  'computer/tasks/document-files.mjs': 'nowhere: it opens a document only to read it',
  'computer/engine/claude/marks.mjs': 'the data of the app',
  // The folder is made only through the rule: `analysis` and `work` of worktree.mjs.
  'computer/engine/worktree.mjs': 'the folder of a task, outside the project', 'computer/engine/task-text.mjs': 'the folder of a task, outside the project',
  // The program that carries a question to the person, and the local socket it speaks through. Both go when the run ends.
  'computer/engine/claude/channel.mjs': 'a temporary folder of its own', 'computer/engine/claude/questions.mjs': 'the temporary folder of the channel',
};
test('nothing else in the app can change a file', async () => {
  const source = fileURLToPath(new URL('../../src/', import.meta.url));
  const files = (await readdir(source, { recursive: true })).map((name) => name.split(path.sep).join('/')).filter((name) => name.endsWith('.mjs'));
  const changes = /import (?:\{[^}]*\b(?:writeFile|appendFile|open|rename|unlink|rm|rmdir|mkdir|copyFile|cp|truncate|symlink|link|chmod|mkdirSync|rmSync|writeFileSync|createWriteStream)\b[^}]*\}|\* as \w+|\w+) from 'node:fs(?:\/promises)?'/;
  const found = [];
  for (const name of files) if (changes.test(await readFile(path.join(source, name), 'utf8'))) found.push(name);
  assert.deepEqual(found.toSorted(), Object.keys(WRITERS).toSorted());
});
