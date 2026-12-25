/** When git gives no answer nobody says that there is no analysis, and the page says how old is what git knows of the platform (slice T7). */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, utimes, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createAnalysisBranch } from '../../src/computer/tasks/analysis-branch.mjs';
import { lastFetch } from '../../src/computer/tasks/last-fetch.mjs';
import { runProgram } from '../../src/computer/tasks/program.mjs';
import { commands, factOf } from '../../src/parts/analysis/computer.mjs';
import { page } from '../tasks/analysis-page.mjs';
import { repository } from '../tasks/analysis-repo.mjs';
import { whole } from '../tasks/analysis-text.mjs';
import { taskFrom } from '../tasks/platform.mjs';

const PATH = 'docs/tasks/70/analysis.md';
const SILENT = { code: null, stdout: '', stderr: '', reason: 'timeout', program: 1 };

describe('git itself', { skip: process.platform === 'win32' && 'not tried on Windows' }, () => {
  const made = [];
  after(() => Promise.all(made.map((one) => one.done())));
  async function open(options) { const repo = await repository(options); made.push(repo); return repo; }
  const readWith = (s, startProgram, more = {}) => createAnalysisBranch({ ...s.given, ...more }, { startProgram }).read(s.folder, '70');
  const factWith = (s, startProgram, more = {}) => factOf(createAnalysisBranch({ ...s.given, ...more }, { startProgram }), s.folder, { key: '70' });

  test('no git, a git that does not answer and one that refuses are three things, and none of them is a folder without git', async () => {
    const s = await open();
    const nowhere = { workbench: { describe: async (about) => ({ ...await s.given.workbench.describe(about), searchPath: '' }) } };
    const refused = async () => ({ code: 128, stdout: '', stderr: "fatal: detected dubious ownership in repository at '/x'", reason: null, program: 1 });
    for (const [state, start, more] of [['no-git', runProgram, nowhere], ['git-silent', async () => SILENT], ['git-refused', refused]]) {
      assert.equal((await readWith(s, start, more)).state, state);
      await assert.rejects(factWith(s, start, more), { message: `analysis-${state}` }, 'the step is not known, and it is not "no analysis"');
    }
    const outside = { ...s, folder: s.home, given: { ...s.given, project: { ...s.given.project, folder: () => s.home } } };
    assert.equal((await readWith(outside, runProgram)).state, 'no-repository');
    assert.equal(await factWith(outside, runProgram), null);
  });

  test('git is asked in English, because one of its sentences is read', async () => {
    const s = await open();
    const languages = new Set();
    await readWith(s, (file, args, options) => { languages.add(options.env.LC_ALL); return runProgram(file, args, options); });
    assert.deepEqual([...languages], ['C']);
  });

  test('whichever of its answers is the one that does not come, nothing false is said', async () => {
    const s = await open();
    const base = await s.commit('analysis/70', { [PATH]: whole() });
    await s.commit('analysis/70', { [PATH]: whole({ risks: 'There.' }) });
    s.git('push', '-q', 'origin', 'analysis/70');
    s.git('fetch', '-q');
    s.git('update-ref', 'refs/heads/analysis/70', base);
    let count = 0;
    const right = await readWith(s, (...given) => { count += 1; return runProgram(...given); });
    assert.deepEqual([right.state, right.relation, right.versions.length], ['found', 'behind', 2]);
    assert.ok(count > 5);
    for (let missing = 1; missing <= count; missing += 1) {
      let at = 0;
      const found = await readWith(s, (...given) => { at += 1; return at === missing ? Promise.resolve(SILENT) : runProgram(...given); });
      assert.ok(['git-silent', 'git-refused'].includes(found.state), `without answer ${missing} of ${count}: ${found.state} ${found.relation}`);
    }
  });

  test('a git that does not answer is not a person without a name', async () => {
    const s = await open();
    const author = (startProgram) => createAnalysisBranch(s.given, { startProgram }).author(s.folder);
    await assert.rejects(author(async () => SILENT), { message: 'analysis-git-silent' });
    await assert.rejects(author(async () => ({ code: 3, stdout: '', stderr: 'bad config line 1', reason: null, program: 1 })), { message: 'analysis-git-refused' });
    const nobody = await open({ signed: false });
    assert.equal(await createAnalysisBranch(nobody.given).author(nobody.folder), null);
  });

  test('the time of the last fetch is told only when all the branches of the platform were fetched', async () => {
    const s = await open();
    const known = async () => { const { hasPlatform, fetched } = await createAnalysisBranch(s.given).read(s.folder, '70'); return [hasPlatform, fetched]; };
    const date = async (iso) => utimes(`${s.top}/.git/FETCH_HEAD`, new Date(iso), new Date(iso));
    s.git('fetch', '-q');
    await date('2026-12-20T08:30:00Z');
    assert.deepEqual(await known(), [true, '2026-12-20T08:30:00Z']);
    await s.commit('analysis/70', { [PATH]: whole() });
    assert.deepEqual(await known(), [true, '2026-12-20T08:30:00Z'], 'and of one that is found');
    s.git('fetch', '-q', 'origin', 'main');
    assert.deepEqual(await known(), [true, null], 'one branch alone says nothing of the others');
    s.git('init', '-q', '--bare', '-b', 'main', `${s.home}/fork.git`);
    s.git('push', '-q', `${s.home}/fork.git`, 'main');
    s.git('remote', 'add', 'fork', `${s.home}/fork.git`);
    s.git('fetch', '-q', 'fork');
    assert.deepEqual(await known(), [true, null], 'and neither does another repository');
    s.git('fetch', '-q', 'origin');
    assert.ok((await known())[1] !== null);
    s.git('remote', 'set-url', 'origin', `${s.home}/nowhere.git`);
    assert.throws(() => s.git('fetch', '-q', 'origin'));
    assert.deepEqual(await known(), [true, null], 'a fetch that failed is no fetch');
    const [alone, never] = [await open({ platform: false }), await open()];
    assert.deepEqual([(await readWith(alone, runProgram)).hasPlatform, (await readWith(alone, runProgram)).fetched], [false, null]);
    s.git('--git-dir', `${never.top}/.git`, 'update-ref', '-d', 'refs/remotes/origin/main');
    s.git('--git-dir', `${never.top}/.git`, 'symbolic-ref', '-d', 'refs/remotes/origin/HEAD');
    assert.equal((await readWith(never, runProgram)).hasPlatform, true, 'also when nothing was ever fetched');
  });

  test('what was fetched from another folder of the same repository counts', async () => {
    const s = await open();
    s.git('worktree', 'add', '-q', '--detach', `${s.home}/beside`, 'main');
    s.git('-C', `${s.home}/beside`, 'fetch', '-q');
    const beside = { ...s, folder: `${s.home}/beside`, given: { ...s.given, project: { ...s.given.project, folder: () => `${s.home}/beside` } } };
    assert.ok((await readWith(beside, runProgram)).fetched);
    s.git('fetch', '-q');
    assert.ok((await readWith(s, runProgram)).fetched);
  });
});

test('the platform is the same one with or without who signs in, over https and ssh', async (t) => {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'last-fetch-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const file = path.join(folder, 'FETCH_HEAD');
  const fetched = async (written, address) => { await writeFile(file, `${'a'.repeat(40)}\tnot-for-merge\tbranch 'main' of ${written}\n`); return await lastFetch([file], address) !== null; };
  for (const [written, address] of [
    ['github.com:example/orders', 'git@github.com:example/orders.git'], ['git@github.com:example/orders', 'git@github.com:example/orders.git'],
    ['ssh://github.com/example/orders', 'ssh://git@github.com/example/orders.git'], ['https://github.com/example/orders', 'https://maria:secret@github.com/example/orders.git/'],
  ]) assert.equal(await fetched(written, address), true, `${written} ${address}`);
  for (const [written, address] of [['github.com:example/fork', 'git@github.com:example/orders.git'], ['/work/a@b:c/orders', '/work/b:c/orders'], ['https://example.com/example/orders', 'https://github.com/example/orders']]) assert.equal(await fetched(written, address), false, written);
});

test('a version that arrived is sent, also when git does not say who the person is afterwards', async () => {
  const task = taskFrom();
  const project = { folder: () => '/x', seen: () => '/x', changing: (act) => act };
  const noted = [];
  const branch = { author: async () => { throw new Error('git-silent'); }, sent: async (...given) => { noted.push(given); return true; }, read: async () => ({ state: 'absent' }) };
  const tasks = { store: { read: async () => task }, drafts: {}, facts: { give() {} }, writes: { send: async () => ({ outcome: 'done', calls: [{ after: '1'.repeat(40) }] }) } };
  const all = commands({ project, tasks, tell() {}, askToConfirm: async () => true }, { branch });
  assert.equal((await all['analysis.send']({ id: task.id, preview: 'p' })).outcome, 'done');
  assert.equal(noted[0][1].author, null, 'and it is noted without a name');
});

describe('the page', () => {
  const SAID = { en: /The platform as git fetched it last, on Dec 20, 2026[^.]*\. The app does not fetch by itself\./, it: /La piattaforma com’era quando git ha scaricato l’ultima volta, il 20 dic 2026[^.]*\. L’app non scarica da sola\./ };
  const FETCHED = { hasPlatform: true, fetched: '2026-12-20T08:30:00Z' };

  test('says how old it is wherever a colleague could have sent something meanwhile', async () => {
    const states = [{ relation: 'same', unsent: [] }, { relation: 'behind', unsent: [] }, { relation: 'ahead' }, { relation: 'only-here' }, { relation: 'only-here', unsent: [], isMerged: true }, { relation: 'apart', unsent: null }];
    for (const language of ['en', 'it']) {
      for (const state of states) assert.match((await page({ language, found: { ...state, ...FETCHED } })).words(), SAID[language], JSON.stringify(state));
      assert.match((await page({ language, texts: [], found: FETCHED })).words(), SAID[language]);
    }
    for (const texts of [[], [whole()]]) assert.match((await page({ texts, found: { hasPlatform: true, fetched: null } })).words(), /It is not known when that was\./);
  });

  test('does not say that there is no analysis when it knows only this computer', async () => {
    const s = await page({ texts: [], found: FETCHED });
    assert.match(s.words(), /No analysis is known on this computer/);
    assert.doesNotMatch(s.words(), /has no analysis yet/);
    const alone = await page({ texts: [], found: { hasPlatform: false, fetched: null } });
    assert.match(alone.words(), /This task has no analysis yet/);
    for (const texts of [[], [whole()]]) assert.doesNotMatch((await page({ texts, local: true, found: FETCHED })).words(), /git fetched it last/, 'a task that is only here is never on the platform');
    assert.doesNotMatch((await page({ found: { hasPlatform: false, fetched: null } })).words(), /git fetched it last/);
  });

  test('says that two branches have parted, and lets nobody correct', async () => {
    const s = await page({ found: { relation: 'apart', unsent: null, ...FETCHED } });
    assert.match(s.words(), /have parted: each has a version that the other does not/);
    assert.equal(s.byId('correct-analysis'), undefined);
  });

  test('says why git gave no answer, and it can be asked again', async () => {
    for (const [state, en, it] of [['no-git', /git was not found on this computer/, /git non è su questo computer/], ['git-silent', /git did not answer in time/, /git non ha risposto in tempo/]]) {
      const [one, other] = [await page({ found: { state } }), await page({ found: { state }, language: 'it' })];
      assert.match(one.words(), en);
      assert.match(other.words(), it);
      assert.ok(one.byId('read-analysis'));
    }
  });
});
