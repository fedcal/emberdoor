/** Screens E-46 and E-47 on the side of the computer: a real folder, an invented GitHub and main branch. */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { createGithubWriters } from '../../src/computer/tasks/github-writers.mjs';
import { createProjectFileWriter } from '../../src/computer/tasks/project-file-writer.mjs';
import { commands } from '../../src/parts/taskApprovers/computer.mjs';
import part from '../../src/parts/taskApprovers/part.mjs';
import { givenOf } from '../tasks/github.mjs';
import { printed } from '../github.mjs';

const folders = [];
after(() => Promise.all(folders.map((folder) => rm(folder, { recursive: true, force: true }))));

const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const github = (accountId) => ({ provider: 'github', accountId });
const PEOPLE = { state: 'read', me: '2', isWhole: true, all: [{ id: '1', login: 'marta-riva', name: 'Marta Riva' }, { id: '2', login: 'luca-conti', name: null }] };
const DELIVERY = json({ environments: [{ id: 'collaudo', role: 'acceptance', approvers: [github('1')] }, { id: 'produzione', role: 'production', approvers: [github('2')] }] });

async function app({ file = null, main = { state: 'absent', text: null, branch: 'main' }, people = PEOPLE, answer = true, delivery = DELIVERY, repository = 'example/orders', during = async () => {} } = {}) {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'task-approvers-'));
  folders.push(folder);
  const at = path.join(folder, '.emberdoor', 'tasks.json');
  if (file !== null) { await mkdir(path.dirname(at)); await writeFile(at, file); }
  const asked = [];
  const given = {
    project: { seen: (request) => { assert.equal(request.project, folder); return folder; }, changing: (act) => act },
    delivery: { read: async () => ({ state: repository ? 'found' : 'absent', repository }), text: async () => delivery },
    askToConfirm: async (question) => { asked.push(question); await during(at); return answer; },
  };
  const branch = { found: main };
  const all = commands(given, { writers: { read: async () => people }, mainBranchFile: { read: async () => branch.found }, projectFileWriter: createProjectFileWriter(given) });
  const run = (name, more = {}) => all[`taskApprovers.${name}`]({ project: folder, ...more });
  return { all, run, asked, folder, at, branch, written: () => readFile(at, 'utf8').catch(() => null) };
}

describe('who approves, on the side of the computer', () => {
  test('it does what the part declares', async () => {
    assert.deepEqual(Object.keys((await app()).all).sort(), [...part.commands].sort());
  });

  test('without a file nobody is chosen, and the people are those GitHub names', async () => {
    const page = await (await app()).run('read');
    assert.deepEqual([page.state, page.exists, page.chosen], ['read', false, { members: [], approvers: [] }]);
    assert.deepEqual(page.rows.map(({ id, login, name, me }) => [id, login, name, me]), [['1', 'marta-riva', 'Marta Riva', false], ['2', 'luca-conti', null, true]]);
    assert.deepEqual(page.trial, { state: 'read', people: [{ provider: 'github', id: '1' }] });
  });

  test('a file that is there is chosen as it is, and an account that GitHub did not name stays in sight', async () => {
    const it = await app({ file: json({ schema: 'task-rules.v1', members: [github('1'), github('77')], approvers: { analysis: [github('77')] } }) });
    const page = await it.run('read');
    assert.deepEqual([page.exists, page.chosen], [true, { members: ['1', '77'], approvers: ['77'] }]);
    assert.deepEqual(page.rows.at(-1), { id: '77', login: null, name: null, me: false, listed: false });
  });

  test('who approves in the file counts as in the group, also when the file does not list them there', async () => {
    const it = await app({ file: json({ schema: 'task-rules.v1', members: [], approvers: { analysis: [github('1')] } }) });
    assert.deepEqual((await it.run('read')).chosen, { members: ['1'], approvers: ['1'] });
    assert.equal((await it.run('preview', { members: ['1'], approvers: ['1'] })).outcome, 'shown');
  });

  test('what cannot be read is said', async () => {
    assert.equal((await (await app({ repository: null })).run('read')).state, 'no-platform');
    assert.equal((await (await app({ file: '{ "schema": ' })).run('read')).state, 'unreadable');
    const offline = await app({ people: { state: 'not-read', reason: 'no-network' }, delivery: null });
    const page = await offline.run('read');
    assert.deepEqual([page.people.state, page.people.reason, page.rows, page.trial.state], ['not-read', 'no-network', [], 'none']);
    assert.deepEqual(await offline.run('preview', { members: ['1'], approvers: [] }), { outcome: 'stale' });
    assert.equal((await (await app({ delivery: 'no' })).run('read')).trial.state, 'unknown');
  });

  test('no new file beside one that the main branch already has', async () => {
    const it = await app({ main: { state: 'read', text: '{}', branch: 'main' } });
    assert.equal((await it.run('read')).behind, true);
    assert.deepEqual(await it.run('preview', { members: ['1'], approvers: [] }), { outcome: 'stale' });
  });

  test('without a file in the folder, a new one is prepared only when the main branch answers that it has none', async () => {
    for (const state of ['not-fetched', 'no-main-branch', 'main-branch-differs', 'unreadable', 'size', 'link', 'no-git', 'no-repository', 'sign-in-in-address']) {
      const it = await app({ main: { state, text: null, branch: null } });
      await it.run('read');
      assert.deepEqual(await it.run('preview', { members: ['1'], approvers: ['1'] }), { outcome: 'stale' }, state);
    }
    const there = await app({ file: json({ schema: 'task-rules.v1', members: [], approvers: { analysis: [] } }), main: { state: 'not-fetched', text: null, branch: null } });
    await there.run('read');
    assert.equal((await there.run('preview', { members: ['1'], approvers: [] })).outcome, 'shown', 'a file that is there is changed all the same');
  });

  test('the main branch is asked again before a new file is prepared', async () => {
    const it = await app();
    await it.run('read');
    it.branch.found = { state: 'not-fetched', text: null, branch: 'main' };
    assert.deepEqual(await it.run('preview', { members: ['1'], approvers: ['1'] }), { outcome: 'held', main: { state: 'not-fetched', branch: 'main' } });
    assert.equal(await it.written(), null);
  });

  test('approvers of another platform are counted, and the dialog says that they stay', async () => {
    const jira = { provider: 'jira', accountId: 'abc' };
    const file = json({ schema: 'task-rules.v1', members: [jira], approvers: { analysis: [jira] } });
    const it = await app({ file });
    const page = await it.run('read');
    assert.deepEqual([page.others, page.otherApprovers], [1, 1], 'one account, though it is in both lists');
    await it.run('save', { id: (await it.run('preview', { members: ['1'], approvers: [] })).id });
    assert.deepEqual(it.asked[0].lines.slice(3, 5), [['confirm.taskApprovers.nobody-here'], ['confirm.taskApprovers.others', { count: 1 }]]);
    const also = await app({ file });
    await also.run('read');
    await also.run('save', { id: (await also.run('preview', { members: ['1'], approvers: ['1'] })).id });
    assert.deepEqual(also.asked[0].lines.slice(3, 5), [['confirm.taskApprovers.approvers', { people: 'marta-riva' }], ['confirm.taskApprovers.others', { count: 1 }]]);
  });

  test('only accounts that were listed, approvers among the members, and somebody in the group', async () => {
    const it = await app();
    await it.run('read');
    for (const choice of [{ members: ['9'], approvers: [] }, { members: ['1'], approvers: ['2'] }, { members: [], approvers: [] }, { members: ['1', '1'], approvers: [] }, { members: 'all', approvers: [] }]) {
      await assert.rejects(it.run('preview', choice), { message: 'unexpected' }, JSON.stringify(choice));
    }
  });

  test('the whole new file is shown, asked, and written with numbers only', async () => {
    const it = await app();
    await it.run('read');
    const shown = await it.run('preview', { members: ['1', '2'], approvers: ['1'] });
    assert.deepEqual([shown.outcome, shown.creates, shown.removed], ['shown', true, 0]);
    assert.equal(await it.written(), null, 'showing writes nothing');
    assert.deepEqual(await it.run('save', { id: shown.id }), { outcome: 'written' });
    const text = await it.written();
    assert.deepEqual(JSON.parse(text), { schema: 'task-rules.v1', members: [github('1'), github('2')], approvers: { analysis: [github('1')] } });
    assert.doesNotMatch(text, /marta|Marta|@/);
    assert.deepEqual(shown.lines.map((line) => line.text).join('\n'), text.trimEnd());
    const [{ lines }] = it.asked;
    assert.deepEqual(lines.slice(2, 4), [['confirm.taskApprovers.members', { people: 'marta-riva, luca-conti' }], ['confirm.taskApprovers.approvers', { people: 'marta-riva' }]]);
  });

  test('with nobody who approves the dialog says so; a no writes nothing', async () => {
    const it = await app({ answer: false });
    await it.run('read');
    const shown = await it.run('preview', { members: ['1'], approvers: [] });
    assert.deepEqual(await it.run('save', { id: shown.id }), { outcome: 'cancelled' });
    assert.deepEqual(it.asked[0].lines[3], ['confirm.taskApprovers.nobody']);
    assert.equal(await it.written(), null);
  });

  test('a file that appeared while the dialog was there is not written over', async () => {
    const it = await app({ during: async (at) => { await mkdir(path.dirname(at)); await writeFile(at, 'theirs\n'); } });
    await it.run('read');
    const shown = await it.run('preview', { members: ['1'], approvers: ['1'] });
    assert.deepEqual(await it.run('save', { id: shown.id }), { outcome: 'changed' });
    assert.equal(await it.written(), 'theirs\n');
  });

  test('looks at the main branch for what was written', async () => {
    const it = await app();
    await it.run('read');
    await it.run('save', { id: (await it.run('preview', { members: ['1'], approvers: ['1'] })).id });
    assert.deepEqual(await it.run('look'), { state: 'absent', branch: 'main', same: null });
    it.branch.found = { state: 'read', text: await it.written(), branch: 'main' };
    assert.deepEqual(await it.run('look'), { state: 'read', branch: 'main', same: true });
  });
});

describe('who may write in the repository', () => {
  const PAGE = 'repos/example/orders/collaborators?per_page=100&page=1';
  function asking(answers) {
    const asked = [];
    const startProgram = async (file, args) => {
      const at = args.at(-1);
      asked.push(args);
      return answers[at] ?? printed(404, { message: 'Not Found' });
    };
    return { asked, writers: createGithubWriters(givenOf(), { startProgram }) };
  }

  test('asks only, and gives each by account, login and name', async () => {
    const { asked, writers } = asking({ user: printed(200, { id: 2, login: 'luca-conti' }), [PAGE]: printed(200, [{ id: 1, login: 'marta-riva', permissions: { push: true } }, { id: 3, login: 'reads-only', permissions: { push: false } }]), 'user/1': printed(200, { id: 1, name: 'Marta Riva' }) });
    assert.deepEqual(await writers.read('example/orders'), { state: 'read', me: '2', all: [{ id: '1', login: 'marta-riva', name: 'Marta Riva' }], isWhole: true });
    assert.equal(asked.some((args) => args.includes('--method') && !args.includes('GET')), false);
  });
  test('whoever may not write there is answered that it is not known', async () => {
    const { writers } = asking({ user: printed(200, { id: 2, login: 'luca-conti' }), [PAGE]: printed(403, { message: 'no' }) });
    assert.deepEqual(await writers.read('example/orders'), { state: 'not-read', reason: 'no-right' });
  });
});
