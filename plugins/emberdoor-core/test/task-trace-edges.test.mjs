/** What lib/task-trace.mjs does at its edges: odd documents, folders that cannot be read, files put there by hand. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { readTrace, taskOfWork, taskPlace, writeHandoff } from '../lib/task-trace.mjs';
import { HANDOFF } from './task-contract-fixtures.mjs';
import { WORK, git, placeIn, project, put, tempDir, worktree } from './task-trace-fixtures.mjs';

const TOKEN = `ghp_${'a1B2'.repeat(9)}`;
const textsIn = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
  .map((e) => fs.readFileSync(path.join(e.parentPath ?? e.path, e.name), 'utf8'));

test('the names of the fields are looked at as they are, at any depth', () => {
  const root = project();
  const tree = worktree(root, 'PRE-70');
  for (const before of ['\t', '\n', '\r\n']) {
    for (const doc of [{ ...WORK, [before + TOKEN]: 1 }, { ...WORK, artifacts: [{ path: 'a.md', [before + TOKEN]: 1 }] }]) {
      const answer = writeHandoff(tree, doc);
      assert.deepEqual([answer.state, answer.gate], ['rejected', 'secret:github-token']);
      for (const text of [JSON.stringify(answer), ...textsIn(path.join(root, '.emberdoor'))]) assert.equal(text.includes(TOKEN), false);
    }
  }
});

test('the texts of a record are judged together, when it is written and when it is read', () => {
  const name = ['aws', 'secret', 'access', 'key'].join('_');
  const value = 'a1B2/'.repeat(8);
  const root = project();
  const tree = worktree(root, 'PRE-70');
  for (const sign of [':', '=', ' : ']) {
    const parts = [
      { openQuestions: [`Set ${name}${sign}`, value] },
      { summary: `Set ${name}${sign}`, openQuestions: [value] },
      { requestedAction: `Set ${name}${sign}`, expectedOutput: value },
      { artifacts: [{ path: `${name}${sign}`, schema: value }] },
      { [`${name}${sign}`]: [value] },
    ];
    for (const part of parts) {
      const doc = { ...WORK, ...part };
      const answer = writeHandoff(tree, doc);
      assert.deepEqual([answer.state, answer.gate], ['rejected', 'secret:aws-secret-key'], JSON.stringify(part));
      for (const text of [JSON.stringify(answer), ...textsIn(path.join(root, '.emberdoor'))]) assert.equal(text.includes(value), false);
      const file = path.join(placeIn(root, 'PRE-70'), '0001.json');
      put(file, JSON.stringify({ schema: 'handoff.v3', ...doc, task: 'PRE-70' }));
      const trace = readTrace(root, 'PRE-70');
      assert.deepEqual(trace.handoffs.map((h) => [h.valid, h.handoff]), [[false, null]], JSON.stringify(part));
      assert.equal(JSON.stringify(trace).includes(value), false);
      fs.rmSync(file);
    }
  }
  assert.equal(writeHandoff(tree, { ...WORK, openQuestions: [`Set ${name} in the secret manager`, 'Then deploy'] }).state, 'written');
});

test('when docs/tasks cannot be read the task is not known, with an order too', (t) => {
  const tree = worktree(project(), 'analysis/PRE-71');
  const real = fs.readdirSync;
  t.mock.method(fs, 'readdirSync', (at, ...rest) => {
    if (String(at) === path.join(tree, 'docs', 'tasks')) throw Object.assign(new Error('denied'), { code: 'EACCES' });
    return real(at, ...rest);
  });
  for (const ordered of [null, 'PRE-70', 'PRE-71']) {
    const found = taskOfWork(tree, { ordered });
    assert.deepEqual([found.key, found.reason], [null, 'tasks-not-read']);
    assert.match(found.say, /docs\/tasks/);
  }
});

test('a project without docs/tasks still takes the order', () => {
  assert.deepEqual(taskOfWork(worktree(project({ keys: [] }), 'PRE-70'), { ordered: 'PRE-70' }), { key: 'PRE-70', from: 'order' });
});

test('a handoff too large to be read back is refused, with the reason', () => {
  const tree = worktree(project(), 'PRE-70');
  const answer = writeHandoff(tree, { ...WORK, assumptions: ['x '.repeat(600_000)] });
  assert.deepEqual([answer.state, answer.gate], ['rejected', 'handoff-contract']);
  assert.match(answer.why[0], /larger than 1000000 bytes/);
  assert.deepEqual(readTrace(tree, 'PRE-70').handoffs, []);
});

test('the key and the place come from the same repository, also through a link', { skip: process.platform === 'win32' }, () => {
  const [a, b] = [project(), project()];
  git(b, 'switch', '-q', '-c', 'PRE-70');
  fs.symlinkSync(path.join(b, 'docs'), path.join(a, 'link'));
  assert.equal(taskPlace(path.join(a, 'link'), 'PRE-70').folder, placeIn(b, 'PRE-70'));
});

test('the text of a document that is not valid is not given, and what can be read is told from what cannot', () => {
  const root = project();
  const docs = [JSON.stringify(HANDOFF), JSON.stringify({ ...HANDOFF, task: 'PRE-71' }), '{ broken', JSON.stringify({ ...HANDOFF, [TOKEN]: 1 })];
  docs.forEach((text, i) => put(path.join(placeIn(root, 'PRE-70'), `000${i + 1}.json`), text));
  put(path.join(placeIn(root, 'PRE-70'), 'stops.jsonl'), `${JSON.stringify({ gate: 'handoff-contract', what: 'handoff', at: TOKEN, why: [TOKEN] })}\n`);
  const trace = readTrace(root, 'PRE-70');
  assert.deepEqual(trace.handoffs.map((h) => [h.valid, h.readable, h.handoff !== null]), [[true, true, true], [false, true, false], [false, false, false], [false, true, false]]);
  assert.equal(JSON.stringify(trace).includes(TOKEN), false);
});

test('a number put there by hand does not hide what comes after it', () => {
  const root = project();
  const tree = worktree(root, 'PRE-70');
  put(path.join(placeIn(root, 'PRE-70'), '0001.JSON'), JSON.stringify({ ...HANDOFF, round: 1 }));
  assert.equal(path.basename(writeHandoff(tree, WORK).file), '0002.json');
  put(path.join(placeIn(root, 'PRE-70'), '999999999.json'), JSON.stringify({ ...HANDOFF, round: 3 }));
  assert.throws(() => writeHandoff(tree, WORK), /no number left/);
  assert.equal(fs.readdirSync(placeIn(root, 'PRE-70')).length, 3, 'nothing is written that would not be listed');
});
