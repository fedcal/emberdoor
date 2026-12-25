/** The commands of E-30 with the real writer of project files and the real service, over a main branch that is invented. */
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { createProjectFileWriter } from '../../src/computer/tasks/project-file-writer.mjs';
import { commands } from '../../src/parts/taskRules/computer.mjs';
import part from '../../src/parts/taskRules/part.mjs';
import { json, opened, RULES } from '../tasks/automatic-app.mjs';

const folders = [];
after(() => Promise.all(folders.map((folder) => rm(folder, { recursive: true, force: true }))));

async function app({ file = json(RULES), main = RULES, answer = true } = {}) {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'task-rules-'));
  folders.push(folder);
  if (file !== null) { await mkdir(path.join(folder, '.emberdoor')); await writeFile(path.join(folder, '.emberdoor', 'tasks.json'), file); }
  const it = opened({ rules: main });
  it.project.open(folder);
  const asked = [];
  const given = {
    project: { ...it.project, seen: (request) => { assert.equal(request.project, folder); return folder; } },
    tasks: { automatic: it.automatic }, askToConfirm: async (question) => { asked.push(question); return answer; },
  };
  const all = commands(given, { projectFileWriter: createProjectFileWriter(given) });
  const run = (name, more = {}) => all[`taskRules.${name}`]({ project: folder, ...more });
  return { ...it, all, run, asked, folder, written: () => readFile(path.join(folder, '.emberdoor', 'tasks.json'), 'utf8').catch(() => null) };
}

describe('what happens by itself, on the side of the computer', () => {
  test('it does what the part declares, and none of it has a word for an approval, a trial or production', async () => {
    const { all } = await app();
    assert.deepEqual(Object.keys(all).sort(), [...part.commands].sort());
  });

  test('reads what counts on the main branch beside what the folder has', async () => {
    const it = await app({ file: json({ ...RULES, automatic: { done: 'alone-and-tell' } }) });
    const page = await it.run('read');
    assert.deepEqual([page.state, page.group.taking, page.group.done, page.how.taking], ['found', 'alone-and-tell', 'ask', 'alone-and-tell']);
    assert.deepEqual([page.file, page.differs], [{ state: 'read', choice: { taking: 'ask', analysisReady: 'ask', merged: 'ask', done: 'alone-and-tell' } }, true]);
    const same = await (await app()).run('read');
    assert.equal(same.differs, false);
  });

  test('a file that is not there, cannot be read, or a main branch that did not answer, is said', async () => {
    assert.deepEqual((await (await app({ file: null, main: null })).run('read')).file, { state: 'absent', choice: null });
    assert.deepEqual((await (await app({ file: '{ "schema": ' })).run('read')).file, { state: 'damaged', choice: null });
    const it = await app();
    it.main.found = { state: 'not-fetched', text: null };
    const page = await it.run('read');
    assert.deepEqual([page.wasRead, page.state, page.differs, page.how.taking], [false, 'not-fetched', null, 'ask']);
  });

  test('the choice of the group is shown as a difference, asked, and written in the folder; it does not count yet', async () => {
    const it = await app();
    const shown = await it.run('preview', { choice: { taking: 'ask', done: 'alone-and-tell' } });
    assert.deepEqual([shown.outcome, shown.added, shown.removed], ['shown', 2, 1]);
    assert.deepEqual(await it.run('save', { id: shown.id }), { outcome: 'written' });
    assert.deepEqual(JSON.parse(await it.written()), { ...RULES, automatic: { taking: 'ask', done: 'alone-and-tell' } });
    assert.equal(it.asked.length, 1);
    assert.ok(it.asked[0].lines.some(([key]) => key === 'confirm.taskRules.counts'));
    assert.equal((await it.run('read')).group.done, 'ask');
  });

  test('a no, an old difference and a file that changed write nothing', async () => {
    const no = await app({ answer: false });
    const { id } = await no.run('preview', { choice: { done: 'alone-and-tell' } });
    assert.deepEqual([await no.run('save', { id }), await no.written()], [{ outcome: 'cancelled' }, json(RULES)]);
    const it = await app();
    const old = await it.run('preview', { choice: { done: 'alone-and-tell' } });
    const other = json({ ...RULES, limits: { openTasksEach: 2 } });
    await writeFile(path.join(it.folder, '.emberdoor', 'tasks.json'), other);
    assert.deepEqual([await it.run('save', { id: old.id }), await it.run('save', { id: 99 }), await it.written()], [{ outcome: 'changed' }, { outcome: 'not-shown' }, other]);
  });

  test('without a file none is made: who approves is not chosen here', async () => {
    const it = await app({ file: null, main: null });
    assert.deepEqual(await it.run('preview', { choice: { taking: 'alone-and-tell' } }), { outcome: 'absent' });
    assert.equal(await it.written(), null);
    const damaged = await app({ file: 'x' });
    assert.deepEqual(await damaged.run('preview', { choice: { taking: 'alone-and-tell' } }), { outcome: 'damaged' });
  });

  test('a window cannot ask for a name that does not exist, or a word that is not one', async () => {
    const it = await app();
    for (const choice of [{ production: 'alone-and-tell' }, { approval: 'alone-and-tell' }, { taking: 'yes' }, null, 'taking', undefined]) await assert.rejects(it.run('preview', { choice }), /unexpected/);
    await assert.rejects(it.run('choose', { name: 'taking', how: 'alone-and-tell' }), /unexpected/);
    await assert.rejects(it.run('choose', { name: 'trial', how: 'ask' }), /unexpected/);
  });

  test('a person asks to be asked, and does as the group again', async () => {
    const it = await app();
    assert.deepEqual([(await it.run('choose', { name: 'taking', how: 'ask' })).chosen, (await it.run('read')).how.taking], [true, 'ask']);
    await it.run('choose', { name: 'taking', how: null });
    assert.equal((await it.run('read')).how.taking, 'alone-and-tell');
    assert.equal(await it.written(), json(RULES), 'the file of the group is not touched');
  });
});
