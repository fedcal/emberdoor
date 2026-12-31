/**
 * The delivery record as it is on the remote now, read with the real program of the plugin against its own fake platform. No
 * network, no account: the address of the remote leads to a folder, by the settings of a home that is made for the test.
 */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import * as disk from '../../src/computer/files.mjs';
import { run } from '../../src/computer/run.mjs';
import { createDeliveryRecord } from '../../src/computer/tasks/delivery-record.mjs';
import { createMainBranchFile } from '../../src/computer/tasks/main-branch-file.mjs';
import { createWorkbench } from '../../src/computer/workbench.mjs';
import { factOf, judge } from '../../src/core/tasks/delivery-answer.mjs';
import { HERE, untilRenamed } from '../repository.mjs';

const PLUGIN = new URL(`../../../plugins/${HERE.marketplace}-delivery/`, import.meta.url);
const from = (name) => import(new URL(name, PLUGIN).href);
const { git, platform } = await from('test/fixtures/platform.mjs');
const { releaseFacts, taskFacts } = await from('test/fixtures/history.mjs');
const { cleanTemps, EMBERDOOR, tempDir } = await from('test/fixtures/project.mjs');
const { reconcile } = await from('lib/reconcile.mjs');

const BRANCH = `${HERE.command}/delivery`;
const REF = `refs/heads/${BRANCH}`;
const FILE = path.join(HERE.folder, 'delivery.json');
const open = [];
after(async () => { for (const p of open) await p.close(); cleanTemps(); });

/** A project whose record has one task that is delivered in a release, unless `isEmpty`. */
async function group({ isEmpty = false } = {}) {
  const p = await platform({ tasks: { 'ORD-142': taskFacts() }, releases: { 'r-7': releaseFacts() } });
  open.push(p);
  if (!isEmpty) await reconcile(p.ctx(p.clone()), { task: 'ORD-142', release: 'r-7' });
  return p;
}
/** Somebody else, who can send to the branch of the record. */
function sending(p, act) {
  const there = path.join(tempDir(), 'there');
  git(path.dirname(there), ['clone', '-q', '-b', BRANCH, p.remote, there]);
  act(there);
  git(there, ['add', '-A']);
  git(there, ['commit', '-q', '--allow-empty', '-m', 'x']);
  git(there, ['push', '-q', '--force', 'origin', `HEAD:${REF}`]);
}
const everyStep = (folder) => readdirSync(folder).filter((name) => name.endsWith('.json')).map((name) => path.join(folder, name));

/** The reader as the app makes it, with a home that has nothing of this computer in it. */
function readerFor(p, options = {}) {
  const env = { ...p.home(), ...options.env };
  const { describe: known } = createWorkbench({ env, platform: process.platform, home: env.HOME, files: disk, run });
  const started = [];
  const delivery = async (project, args, { cwd = project, env: more = {} } = {}) => {
    started.push({ project, args, cwd, env: more });
    if (options.refused) return { refused: options.refused };
    const { EMBERDOOR_PROJECT_DIR: _, ...clean } = env;
    const { status, stdout } = spawnSync(process.execPath, [EMBERDOOR, 'delivery', ...args], { cwd, env: { ...clean, ...more }, encoding: 'utf8', timeout: 60_000 });
    await options.held?.(started.length);
    return { code: status, stdout };
  };
  const workbench = { describe: known, delivery };
  const copies = tempDir();
  const record = createDeliveryRecord({ workbench, env, mainBranchFile: createMainBranchFile({ workbench, env }) }, { temporary: copies, also: options.also });
  return { read: (project) => record.read(project), change: record.change, started, left: () => readdirSync(copies) };
}
const taskOf = (key = 'ORD-142') => ({ key, source: { provider: 'jira', place: 'example.atlassian.net/ORD' } });
/** The answer about a task of the project that the example of the plugin names. */
const about = (reading, key) => judge(taskOf(key), reading.file ? { ...reading, file: JSON.stringify({ forge: { provider: 'github', repository: 'example/orders' }, tracker: { provider: 'jira', site: 'https://example.atlassian.net', project: 'ORD' } }) } : reading);
const inGit = (project) => ({ refs: git(project, ['for-each-ref']), files: readdirSync(path.join(project, '.git')).sort(), status: git(project, ['status', '--porcelain']) });

describe('the record on the remote', { skip: untilRenamed }, () => {
  test('is read whole, with the release of the task, and nothing in the project or beside it is left behind', async () => {
    const p = await group();
    const project = p.clone();
    const before = inGit(project);
    const reader = readerFor(p);
    const reading = await reader.read(project);
    assert.deepEqual([reading.state, reading.rewritten, reading.problems, reading.tasks.map(({ id }) => id), reading.releases.map(({ id }) => id)], ['read', false, [], ['ORD-142'], ['r-7']]);
    assert.equal(reading.tip, git(p.remote, ['rev-parse', REF]));
    assert.equal(about(reading).answer, 'known');
    assert.deepEqual([inGit(project), reader.left()], [before, []]);
    assert.deepEqual(reader.started.map(({ project: one, args, cwd }) => [one, args, cwd === project]), [[project, ['status', '--fetch', '--json'], false]]);
  });

  test('that nobody made is "no record", and steps that somebody else sent since count at once', async () => {
    const p = await group({ isEmpty: true });
    const [project, reader] = [p.clone(), readerFor(p)];
    const none = await reader.read(project);
    assert.deepEqual([none.state, none.tip, about(none).answer], ['read', null, 'no-record']);
    await reconcile(p.ctx(p.clone()), { task: 'ORD-142', release: 'r-7' });
    assert.equal(about(await reader.read(project)).answer, 'known');
    assert.equal(about(await reader.read(project), 'ORD-999').answer, 'no-record');
  });

  test('with damaged steps is damaged, for the task itself and for the others, and never "no record"', async () => {
    const p = await group();
    sending(p, (there) => { for (const step of everyStep(path.join(there, 'tasks', 'ORD-142'))) writeFileSync(step, '{'); });
    const reading = await readerFor(p).read(p.clone());
    for (const key of ['ORD-142', 'ORD-999']) assert.deepEqual([about(reading, key).answer, factOf(about(reading, key))], ['damaged', null], key);
    assert.match(reading.problems[0].path, /^tasks\/ORD-142\//);
  });

  test('is known again after a plain commit that takes the damaged file away: the branch is not written again', async () => {
    const p = await group();
    const [project, reader] = [p.clone(), readerFor(p)];
    sending(p, (there) => writeFileSync(path.join(there, 'tasks', 'notes.txt'), 'x'));
    const damaged = about(await reader.read(project));
    assert.deepEqual([damaged.answer, damaged.problems.map(({ path: where }) => where)], ['damaged', ['tasks/notes.txt']]);
    sending(p, (there) => rmSync(path.join(there, 'tasks', 'notes.txt')));
    assert.equal(about(await reader.read(project)).answer, 'known');
  });

  test('is not taken from a reference that somebody moved by hand in the project', async () => {
    const p = await group();
    const project = p.clone();
    git(project, ['fetch', '-q', '--no-tags', p.remote, `+${REF}:refs/${BRANCH}`]);
    git(p.remote, ['update-ref', '-d', REF]);
    assert.match(git(project, ['for-each-ref', `refs/${BRANCH}`]), /commit/);
    assert.equal(about(await readerFor(p).read(project)).answer, 'no-record', 'the project has a record that the remote does not');
  });

  test('that lost what this app saw before is damaged, whether it was written again or taken away', async () => {
    for (const change of [
      (p) => { const other = git(p.remote, ['commit-tree', '-m', 'x', git(p.remote, ['rev-parse', `${REF}^{tree}`])]); git(p.remote, ['update-ref', REF, other]); },
      (p) => git(p.remote, ['update-ref', '-d', REF]),
    ]) {
      const p = await group();
      const [project, reader] = [p.clone(), readerFor(p)];
      await reader.read(project);
      change(p);
      for (const time of ['at once', 'and later']) assert.equal(about(await reader.read(project)).answer, 'damaged', time);
    }
  });

  test('that two look at together is not damaged because the later one saw a newer step first', async () => {
    const p = await group();
    let letGo;
    const held = new Promise((resolve) => { letGo = resolve; });
    let isAsked;
    const asked = new Promise((resolve) => { isAsked = resolve; });
    const app = readerFor(p, { held: (number) => { if (number === 1) { isAsked(); return held; } return null; } });
    const project = p.clone();
    const slow = app.read(project);
    await asked;
    sending(p, () => {});
    const quick = await app.read(project);
    letGo();
    assert.deepEqual([(await slow).rewritten, quick.rewritten, (await slow).tip === quick.tip, (await app.read(project)).rewritten], [false, false, true, false], 'the slow one looks again');
    git(p.remote, ['update-ref', REF, git(p.remote, ['commit-tree', '-m', 'x', git(p.remote, ['rev-parse', `${REF}^{tree}`])])]);
    assert.equal((await app.read(project)).rewritten, true, 'and what was lost is still seen');
  });
  /** A gate for each reading: `[asked, open]`, when it has fetched, and what lets it go on. */
  const gatesFor = (numbers) => new Map(numbers.map((number) => {
    const gate = {};
    gate.asked = new Promise((resolve) => { gate.isAsked = resolve; });
    gate.opened = new Promise((resolve) => { gate.open = resolve; });
    return [number, gate];
  }));
  test('that is written again between two that look together is damaged for the one that ends last, and from then on', async () => {
    for (const before of [0, 1]) for (const order of [[0, 1], [1, 0]]) {
      const p = await group();
      const project = p.clone();
      const gates = gatesFor([before + 1, before + 2]);
      const app = readerFor(p, { held: (number) => { gates.get(number)?.isAsked(); return gates.get(number)?.opened; } });
      if (before > 0) await app.read(project);
      // Both come from what was there, so only the other reading can tell that the first of them was lost.
      const base = git(p.remote, ['rev-parse', REF]);
      const readings = [];
      for (const [i, message] of ['lost', 'new'].entries()) {
        git(p.remote, ['update-ref', REF, git(p.remote, ['commit-tree', '-p', base, '-m', message, `${base}^{tree}`])]);
        readings.push(app.read(project));
        await gates.get(before + 1 + i).asked;
      }
      const ended = [];
      for (const i of order) { gates.get(before + 1 + i).open(); ended.push((await readings[i]).rewritten); }
      assert.deepEqual([ended, (await app.read(project)).rewritten], [[false, true], true], `${before} read before, ${order} end`);
    }
  });
  test('is asked for with the sign-in of the person, and with nothing else of this computer', async () => {
    const p = await group({ isEmpty: true });
    const app = readerFor(p, { env: { SSH_AUTH_SOCK: '/agent', A_SECRET: 'x' } });
    await app.read(p.clone());
    assert.deepEqual(app.started.map(({ env }) => env), [{ SSH_AUTH_SOCK: '/agent' }]);
  });
  test('when the remote does not answer nothing older takes its place', async () => {
    const p = await group();
    const [project, reader] = [p.clone(), readerFor(p)];
    await reader.read(project);
    rmSync(p.remote, { recursive: true });
    assert.deepEqual(await reader.read(project), { state: 'not-read', reason: 'not-fetched' });
    assert.deepEqual(reader.left(), []);
  });

  test('a program that is not there, is off or takes too long is a reason, and what it did not say is one too', async () => {
    const p = await group();
    for (const refused of ['emberdoor', 'disabled', 'timeout', 'too-much']) assert.deepEqual(await readerFor(p, { refused }).read(p.clone()), { state: 'not-read', reason: refused });
  });
});

describe('the delivery file', { skip: untilRenamed }, () => {
  test('is the one of the main branch: that of the working folder counts for nothing', async () => {
    const p = await group();
    const project = p.clone();
    const mine = JSON.parse(readFileSync(path.join(project, FILE), 'utf8'));
    writeFileSync(path.join(project, FILE), JSON.stringify({ ...mine, tenant: 'other' }));
    const reading = await readerFor(p).read(project);
    assert.deepEqual([about(reading).answer, JSON.parse(reading.file).tenant], ['known', mine.tenant]);
    rmSync(path.join(project, FILE));
    assert.equal(about(await readerFor(p).read(project)).answer, 'known');
  });
  test('when the main branch has none the project does not use the record, and the program is not started', async () => {
    const p = await group();
    const seed = path.join(path.dirname(p.remote), 'seed');
    rmSync(path.join(seed, FILE));
    git(seed, ['commit', '-q', '-a', '-m', 'x']);
    git(seed, ['push', '-q', p.remote, 'main']);
    const reader = readerFor(p);
    assert.deepEqual([await reader.read(p.clone()), reader.started], [{ state: 'not-used' }, []]);
  });
  test('of a folder that is no repository there is no record either', async () => {
    const p = await group({ isEmpty: true });
    assert.deepEqual(await readerFor(p).read(tempDir()), { state: 'not-used' });
  });
  test('that names another repository than the remote has gives no record of it', async () => {
    const p = await group();
    p.changeTenant((tenant) => { tenant.forge.repository = 'example/other'; });
    assert.equal((await readerFor(p).read(p.clone())).state, 'not-read');
  });
});

describe('what the project says of the plugin', { skip: untilRenamed }, () => {
  const NAME = `${HERE.marketplace}-delivery@${HERE.marketplace}`;
  const settings = (folder, name, enabledPlugins) => { mkdirSync(path.join(folder, '.claude'), { recursive: true }); writeFileSync(path.join(folder, '.claude', name), JSON.stringify({ enabledPlugins, hooks: { planted: true } })); };
  test('holds in the folder where the record is read: on for this project only, or off', async () => {
    const p = await group();
    const home = tempDir();
    writeFileSync(path.join(home, '.gitconfig'), readFileSync(path.join(p.home().HOME, '.gitconfig')));
    settings(home, 'settings.json', { 'another@one': true });
    const reader = readerFor(p, { env: { HOME: home, USERPROFILE: home } });
    const project = p.clone();
    assert.equal((await reader.read(project)).state, 'not-read', 'nobody switched it on');
    settings(project, 'settings.json', { [NAME]: true });
    assert.equal((await reader.read(project)).state, 'read');
    settings(project, 'settings.local.json', { [NAME]: false });
    assert.equal((await reader.read(project)).state, 'not-read', 'the person switched it off here');
  });
});

describe('a second kind of file on the same branch', { skip: untilRenamed }, () => {
  test('comes out of the same fetch, beside the steps', async () => {
    const p = await group();
    sending(p, (there) => {
      for (const [name, text] of [['1.json', '{"a":1}'], ['2.json', 'x'.repeat(300_000)], ['3.json', Buffer.from([0xff, 0xfe])]]) { mkdirSync(path.join(there, 'decisions', 'ORD-142'), { recursive: true }); writeFileSync(path.join(there, 'decisions', 'ORD-142', name), text); }
    });
    const reader = readerFor(p, { also: ['decisions', 'nothing-there'] });
    const reading = await reader.read(p.clone());
    assert.deepEqual(reading.others, {
      decisions: [{ path: 'decisions/ORD-142/1.json', state: 'read', text: '{"a":1}' }, { path: 'decisions/ORD-142/2.json', state: 'damaged', text: null }, { path: 'decisions/ORD-142/3.json', state: 'damaged', text: null }],
      'nothing-there': [],
    });
    assert.deepEqual([reader.started.length, about(reading).answer], [1, 'known']);
  });
  test('is an empty list when nobody made the branch', async () => {
    const p = await group({ isEmpty: true });
    assert.deepEqual((await readerFor(p, { also: ['decisions'] }).read(p.clone())).others, { decisions: [] });
  });
});

test('GitHub is asked about one task, in the repository of the main branch', async () => {
  const asked = [];
  const record = createDeliveryRecord({ workbench: { delivery: async (...given) => { asked.push(given); return { code: 0, stdout: '' }; } }, mainBranchFile: {}, env: {} });
  await record.change('/work', 'example/orders', '70');
  assert.deepEqual(asked.map(([project, args]) => [project, args]), [['/work', ['read', '70', '--repository', 'example/orders', '--json']]]);
});
