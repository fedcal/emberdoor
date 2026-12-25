/** The commands of E-03 with the real writer of project files, an invented platform and a main branch in memory. */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { createDelivery } from '../../src/computer/delivery-file.mjs';
import { createGithubRead } from '../../src/computer/tasks/github-read.mjs';
import { createProjectFileWriter } from '../../src/computer/tasks/project-file-writer.mjs';
import { commands } from '../../src/parts/taskStates/computer.mjs';

const folders = [];
after(() => Promise.all(folders.map((folder) => rm(folder, { recursive: true, force: true }))));

const AT = '2026-12-25T08:00:00Z';
const BOARD = { id: 'example/orders/projects/3', name: 'Orders', kind: 'project' };
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const task = (id, state) => ({ id, source: { provider: 'github' }, fields: { state: { read: state } } });

async function app({ main = null, file = null, states = ['Todo', 'In Progress', 'Done', 'On Hold'], places = [{ id: 'example/orders', name: 'example/orders', kind: 'issues' }, BOARD], delivery = null, tasks = [], answer = true, mainState } = {}) {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'state-map-'));
  folders.push(folder);
  if (file !== null) { await mkdir(path.join(folder, '.emberdoor')); await writeFile(path.join(folder, '.emberdoor', 'tracker.json'), file); }
  const branch = { text: main };
  const asked = [];
  const givers = new Map();
  const given = {
    project: { seen: () => folder, folder: () => folder },
    delivery: { read: async () => ({ state: 'found', repository: 'example/orders' }), text: async () => delivery },
    tasks: {
      facts: { give: (name, read) => givers.set(name, read) },
      store: { entries: async () => ({ tasks: tasks.map(({ id }) => ({ id })), whole: true }), read: async (id) => tasks.find((one) => one.id === id) },
    },
    askToConfirm: async (question) => { asked.push(question); return answer; },
  };
  const platform = () => ({
    places: async () => ({ state: 'ok', value: places, at: AT }),
    states: async () => ({ state: 'ok', value: states, at: AT }),
  });
  let reads = 0;
  const clock = { now: 0 };
  const mainBranchFile = { read: async () => { reads += 1; return mainState ? { state: mainState, text: null } : branch.text === null ? { state: 'absent', text: null } : { state: 'read', text: branch.text, branch: 'main' }; } };
  const all = commands(given, { platform, mainBranchFile, projectFileWriter: createProjectFileWriter(given), clock: () => clock.now });
  const run = (name, input) => all[`taskStates.${name}`](input);
  return { run, branch, asked, givers, folder, clock, reads: () => reads, written: () => readFile(path.join(folder, '.emberdoor', 'tracker.json'), 'utf8').catch(() => null) };
}

describe('the page of the states reads', () => {
  test('the options of the board, a proposal by their names, and what is left out with how many tasks have it', async () => {
    const host = await app({ tasks: [task('a', 'On Hold'), task('b', 'On Hold'), task('c', 'Todo')] });
    const page = await host.run('read', {});
    assert.deepEqual([page.state, page.board.id, page.source, page.choice.map['to-do'], page.choice.map.done], ['read', BOARD.id, 'proposal', 'Todo', 'Done']);
    assert.deepEqual([page.options.includes('On Hold'), page.counts['On Hold'], page.counts.Todo], [true, 2, 1]);
  });
  test('the file in the folder, and that the main branch has another', async () => {
    const host = await app({ main: json({ stepStates: { done: 'Done' } }), file: json({ stepStates: { done: 'On Hold', merged: 'Gone' } }) });
    const page = await host.run('read', {});
    assert.deepEqual([page.source, page.choice.map, page.differs, page.gone], ['file', { done: 'On Hold' }, true, ['Gone']]);
  });
  test('a disagreement with the delivery file is said while the main branch has no tracker.json', async () => {
    const delivery = json({ tracker: { stateMap: { Done: 'cancelled' } } });
    const told = [{ state: 'Done', delivery: 'cancelled', steps: ['done'] }];
    const filed = await app({ delivery, file: json({ stepStates: { done: 'Done' } }) });
    assert.deepEqual((await filed.run('read', {})).disagreements, told);
    const chosen = await app({ delivery });
    await chosen.run('read', {});
    assert.deepEqual((await chosen.run('preview', { map: { done: 'Done' }, others: {} })).disagreements, told);
  });
  test('a board without the field, and a repository without a board, have no options', async () => {
    assert.equal((await (await app({ states: null })).run('read', {})).options, null);
    const issues = await app({ places: [{ id: 'example/orders', name: 'example/orders', kind: 'issues' }] });
    assert.deepEqual([(await issues.run('read', {})).options, (await issues.run('read', {})).board], [null, null]);
  });
  test('a file that cannot be read is said, and nothing can be saved over it', async () => {
    const host = await app({ file: '{' });
    assert.deepEqual([(await host.run('read', {})).state, (await host.run('preview', { map: {}, others: {} })).outcome], ['unreadable', 'stale']);
  });
});

describe('saving', () => {
  const choice = { map: { 'to-do': 'Todo', done: 'Done' }, others: { 'On Hold': 'stopped' } };
  test('the difference first, then the dialog, then the file', async () => {
    const host = await app({ tasks: [task('a', 'In Progress')] });
    await host.run('read', {});
    const shown = await host.run('preview', choice);
    assert.deepEqual([shown.outcome, shown.lines.some(({ text }) => text.includes('"to-do": "Todo"')), shown.unmatched, host.asked.length, await host.written()],
      ['shown', true, [{ state: 'In Progress', tasks: 1 }], 0, null]);
    assert.equal((await host.run('save', { id: shown.id })).outcome, 'written');
    assert.equal(host.asked[0].title[0], 'confirm.taskStates.title');
    assert.deepEqual(JSON.parse(await host.written()), { provider: 'github', stepStates: choice.map, otherStates: choice.others });
  });
  test('when the person says no, nothing is written', async () => {
    const host = await app({ answer: false });
    await host.run('read', {});
    const shown = await host.run('preview', choice);
    assert.deepEqual([(await host.run('save', { id: shown.id })).outcome, await host.written()], ['cancelled', null]);
  });
  test('a main branch that changed since it was read: nothing is written, and both versions are told', async () => {
    const host = await app({ main: json({ stepStates: { done: 'Done' } }) });
    await host.run('read', {});
    const shown = await host.run('preview', choice);
    host.branch.text = json({ stepStates: { done: 'On Hold' } });
    const answer = await host.run('save', { id: shown.id });
    assert.deepEqual([answer.outcome, answer.lines.some(({ kind, text }) => kind === 'added' && text.includes('On Hold')), host.asked.length, await host.written()], ['changed', true, 0, null]);
    assert.equal((await host.run('preview', choice)).outcome, 'changed');
  });
  test('a file of the folder that changed while the person chose', async () => {
    const host = await app({ file: json({ stepStates: { done: 'Done' } }) });
    await host.run('read', {});
    await writeFile(path.join(host.folder, '.emberdoor', 'tracker.json'), json({ stepStates: { done: 'Todo' } }));
    assert.equal((await host.run('preview', choice)).outcome, 'changed');
  });
  test('a file of the folder that changed after the difference was shown', async () => {
    const host = await app({ file: json({ stepStates: { done: 'Done' } }) });
    await host.run('read', {});
    const shown = await host.run('preview', choice);
    await writeFile(path.join(host.folder, '.emberdoor', 'tracker.json'), json({ stepStates: { done: 'Todo' } }));
    const answer = await host.run('save', { id: shown.id });
    assert.deepEqual([answer.outcome, answer.where, answer.lines.length > 0], ['changed', 'folder', true]);
  });
  test('what the board does not have is refused', async () => {
    const host = await app();
    await host.run('read', {});
    await assert.rejects(host.run('preview', { map: { done: 'Shipped' }, others: {} }), /unexpected/);
  });
});

describe('states that are not options of a board', () => {
  const issues = { places: [{ id: 'example/orders', name: 'example/orders', kind: 'issues' }] };
  test('"open" and "closed" of issues outside a board are matched like the others, and start not matched', async () => {
    const host = await app({ ...issues, tasks: [task('a', 'open'), task('b', 'closed:completed')] });
    const page = await host.run('read', {});
    assert.deepEqual([page.options, page.extra, page.choice], [null, ['open', 'closed', 'closed:completed'], { map: {}, others: {} }]);
    const shown = await host.run('preview', { map: {}, others: { open: 'to-do' } });
    await host.run('save', { id: shown.id });
    assert.deepEqual(JSON.parse(await host.written()).otherStates, { open: 'to-do' });
    host.branch.text = await host.written();
    assert.deepEqual(await host.givers.get('mapped')(task('a', 'open')), ['planned']);
  });
  test('without options of a board, saving keeps the map that is in the file', async () => {
    const filed = { stepStates: { done: 'Done' }, otherStates: { 'On Hold': 'stopped' } };
    for (const more of [{ states: null }, issues]) {
      const host = await app({ ...more, file: json(filed) });
      assert.deepEqual((await host.run('read', {})).gone, [], 'nothing is known to be gone');
      const shown = await host.run('preview', { map: {}, others: { open: 'to-do' } });
      await host.run('save', { id: shown.id });
      const written = JSON.parse(await host.written());
      assert.deepEqual([written.stepStates, written.otherStates], [filed.stepStates, { 'On Hold': 'stopped', open: 'to-do' }]);
    }
  });
  test('states that tasks have and the board lacks are listed, and only read', async () => {
    const host = await app({ tasks: [task('a', 'open'), task('b', 'Old column'), task('c', 'Todo')] });
    const page = await host.run('read', {});
    assert.deepEqual([page.extra, page.choice.others], [['Old column', 'open'], {}]);
    await assert.rejects(host.run('preview', { map: { done: 'Old column' }, others: {} }), /unexpected/);
    assert.equal((await host.run('preview', { map: {}, others: { 'Old column': 'done' } })).outcome, 'shown');
  });
});

describe('the states of a board, from GitHub', () => {
  const printed = (body) => ({ code: 0, stdout: `HTTP/2.0 200 OK\n\n${JSON.stringify(body)}`, stderr: '' });
  async function ask(fields, place = 'example/orders/projects/3') {
    const calls = [];
    const start = async (args) => { calls.push(args.join(' ')); return printed(args.at(-1).endsWith('repos/example/orders') || args.at(-1) === 'repos/example/orders' ? { owner: { login: 'example', type: 'Organization' } } : fields); };
    const github = createGithubRead({ project: { folder: () => '/a' }, delivery: { read: async () => ({ state: 'found', repository: 'example/orders' }) }, env: {}, workbench: {} }, { find: async () => start });
    return { answer: await github.states(place), calls };
  }
  const option = (raw) => ({ id: raw, name: { raw, html: raw }, description: { raw: '', html: '' }, color: 'GRAY' });
  test('the options of the field Status, asked with GET only', async () => {
    const { answer, calls } = await ask([{ id: 1, name: 'Title', data_type: 'title' }, { id: 2, name: 'Status', data_type: 'single_select', options: [option('Todo'), option('Done'), option('Done')] }]);
    assert.deepEqual([answer.state, answer.value], ['ok', ['Todo', 'Done']]);
    assert.ok(calls.every((call) => call.includes('--method GET')), calls.join('\n'));
  });
  test('a board without the field has none, and one without a form that is known was not read', async () => {
    assert.equal((await ask([{ id: 1, name: 'Title', data_type: 'title' }])).answer.value, null);
    assert.equal((await ask([{ id: 2, name: 'Status', data_type: 'single_select', options: [{ id: 'x' }] }])).answer.state, 'not-read');
    assert.equal((await ask([], 'example/orders')).answer.value, null);
  });
});

describe('the text of the delivery file', () => {
  test('as it is, or null', async () => {
    const host = await app();
    assert.equal(await createDelivery().text(host.folder), null);
    await mkdir(path.join(host.folder, '.emberdoor'));
    await writeFile(path.join(host.folder, '.emberdoor', 'delivery.json'), '{"a":1}');
    assert.equal(await createDelivery().text(host.folder), '{"a":1}');
  });
});

describe('the fact `mapped` of a task', () => {
  const one = (state) => task('github:example/orders#1', state);
  test('the words of the framework, from the main branch', async () => {
    const host = await app({ main: json({ stepStates: { done: 'Done' } }) });
    assert.deepEqual(await host.givers.get('mapped')(one('Done')), ['delivered']);
    assert.equal(await host.givers.get('mapped')(one('Boh')), null);
    assert.equal(await host.givers.get('mapped')({ source: { provider: 'local' }, fields: { state: { read: 'Done' } } }), null);
  });
  test('a list of tasks reads the file once, and a later one reads it again', async () => {
    const host = await app({ main: json({ stepStates: { done: 'Done' } }) });
    const mapped = host.givers.get('mapped');
    await Promise.all([mapped(one('Done')), mapped(one('Todo'))]);
    await mapped(one('Done'));
    assert.equal(host.reads(), 1);
    host.clock.now += 5_000;
    await mapped(one('Done'));
    assert.equal(host.reads(), 2);
  });
  test('what could not be read is not "nothing matches"', async () => {
    const host = await app({ mainState: 'not-fetched' });
    await assert.rejects(host.givers.get('mapped')(one('Done')));
  });
});
