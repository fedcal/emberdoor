/** The part between the window and the reading: which project is asked about, and which pages can be opened. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import * as files from '../../src/computer/files.mjs';
import { createRemote } from '../../src/computer/remote.mjs';
import { run } from '../../src/computer/run.mjs';
import { readDelivery } from '../../src/core/delivery-file.mjs';
import { outcomeOf } from '../../src/core/outcome.mjs';
import { pageOf } from '../../src/core/remote-paths.mjs';
import { createSession } from '../../src/core/session.mjs';
import { answer, createCommands } from '../../src/main/commands.mjs';
import { PARTS } from '../../src/parts/index.mjs';
import { testHost } from '../host.mjs';
import { CHANGED, deliveryText } from '../named-there.mjs';
import { until } from '../wait.mjs';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const EXAMPLE = JSON.parse(read('remote.fixture.json'));
const DELIVERY = read('delivery.fixture.json');

async function app({ reading = EXAMPLE, text = DELIVERY, folders = ['/work/rooms', '/work/other'] } = {}) {
  const opened = [];
  const given = [];
  const commands = await createCommands(PARTS, testHost({
    cycle: { read() {} }, approvals: {},
    delivery: { read: async () => readDelivery(text) },
    remote: { read: async (facts) => { given.push(facts); return structuredClone(reading); } },
    openPage: async (page) => { opened.push(page); },
    chooseFolder: async () => folders.shift(),
  }));
  return { opened, given, ask: (name, request) => answer(commands[name], request, () => {}) };
}

test('only the project that the page shows is asked about, with what its own file says', async () => {
  const { ask, given } = await app();
  assert.equal((await ask('remote.ask', { project: '/work/rooms' })).error, 'no-project');
  await ask('project.choose');
  assert.equal((await ask('remote.ask', { project: '/work/other' })).error, 'other-project');
  assert.deepEqual(given, []);
  assert.deepEqual((await ask('remote.ask', { project: '/work/rooms' })).data, EXAMPLE);
  assert.deepEqual([given[0].repository, given[0].environments.map(({ id, remoteName }) => [id, remoteName])], ['acme/room-booking', [['sviluppo', 'sviluppo'], ['collaudo', 'collaudo'], ['produzione', 'produzione']]]);
});

test('the file can say another name for an environment there, and another platform has no repository here', () => {
  const change = (edit) => { const file = JSON.parse(DELIVERY); edit(file); return readDelivery(JSON.stringify(file)); };
  assert.equal(change((f) => { f.environments[0].forgeEnvironment = 'live/eu'; }).environments[2].remoteName, 'live/eu');
  for (const wrong of ['', 5, null, 'x'.repeat(256)]) assert.equal(change((f) => { f.environments[0].forgeEnvironment = wrong; }).environments[2].remoteName, null, `not the name of another: ${String(wrong).slice(0, 9)}`);
  assert.equal(change(() => {}).repository, 'acme/room-booking');
  for (const wrong of ['acme/..', '../acme', '--method/x', '-X/y', 'acme/x?y', 'acme/{repo}', 'acme/x/y', 'acme', 'acme/x\n', '%2e/x', 5]) {
    const { repository } = change((f) => { f.forge.repository = wrong; });
    assert.ok(repository === null || wrong.startsWith('-'), String(wrong));
  }
  assert.equal(change((f) => { f.forge.provider = 'gitlab'; }).repository, null);
  assert.equal(change((f) => { f.forge.site = 'https://git.example'; }).repository, null);
  assert.equal(change((f) => { delete f.forge; }).repository, null);
});

test('texts of the platform are plain before the window has them', async () => {
  const reading = structuredClone(EXAMPLE);
  reading.release.version = `v1\u202E${'x'.repeat(400)}`;
  const { ask } = await app({ reading });
  await ask('project.choose');
  const { data } = await ask('remote.ask', { project: '/work/rooms' });
  assert.ok(!data.release.version.includes('\u202E') && [...data.release.version].length <= 201);
});

test('a page is opened by an id of the last reading, for the project it was made for', async () => {
  const { ask, opened } = await app();
  await ask('project.choose');
  assert.equal((await ask('remote.open', { id: 'release' })).ok, false, 'nothing was read');
  await ask('remote.ask', { project: '/work/rooms' });
  assert.equal((await ask('remote.open', { id: 'waiting.701-31' })).ok, true);
  assert.equal((await ask('remote.open', { id: 'release' })).ok, true);
  assert.deepEqual(opened, ['https://github.com/acme/room-booking/actions/runs/701', 'https://github.com/acme/room-booking/releases/tag/v1.4.0']);
  await ask('project.choose');
  assert.equal((await ask('remote.open', { id: 'release' })).ok, false, 'it was read for the project before');
  assert.equal(opened.length, 2);
});

test('asking again and again is stopped, and the pages of the reading that is still shown go on opening', async () => {
  const { ask, given, opened } = await app();
  await ask('project.choose');
  const replies = [];
  for (let i = 0; i < 6; i += 1) replies.push(await ask('remote.ask', { project: '/work/rooms' }));
  assert.deepEqual([replies.map(({ ok }) => ok), replies.at(-1).error, given.length], [[true, true, true, true, true, false], 'too-often', 5]);
  assert.equal((await ask('remote.open', { id: 'release' })).ok, true);
  assert.equal(opened.length, 1);
});

/** An app whose reading goes on until it is stopped, or until `finish`. */
async function slowApp() {
  const closing = [];
  const readings = [];
  const folders = ['/work/rooms', '/work/other'];
  const commands = await createCommands(PARTS, testHost({
    cycle: { read() {} }, approvals: {},
    delivery: { read: async () => readDelivery(DELIVERY) },
    remote: { read: ({ signal }) => new Promise((resolve) => { readings.push({ signal, finish: () => resolve(structuredClone(EXAMPLE)) }); signal.addEventListener('abort', () => resolve({ ...EXAMPLE, state: 'unfinished' })); }) },
    onClosed: (act) => { closing.push(act); },
    chooseFolder: async () => folders.shift() ?? null,
  }));
  const ask = (name, request) => answer(commands[name], request, () => {});
  const settle = () => new Promise((resolve) => { setImmediate(resolve); });
  await ask('project.choose');
  return { ask, readings, settle, close: () => { for (const act of closing) act(); } };
}

test('a reading stops when another project is opened, and is never given for it', async () => {
  const { ask, readings, settle } = await slowApp();
  const first = ask('remote.ask', { project: '/work/rooms' });
  await settle();
  assert.equal(readings[0].signal.aborted, false);
  await ask('project.choose');
  assert.equal(readings[0].signal.aborted, true);
  assert.deepEqual(await first, { ok: false, error: 'other-project' });
  const second = ask('remote.ask', { project: '/work/other' });
  await settle();
  assert.equal(readings[1].signal.aborted, false, 'the new project has a signal of its own');
  readings[1].finish();
  assert.equal((await second).ok, true);
  await ask('project.choose');
  assert.equal(readings[1].signal.aborted, false, 'a dialog that was cancelled changes nothing');
  assert.equal((await ask('remote.open', { id: 'release' })).ok, true);
});

test('a reading stops when its window closes, and one that is asked after that is new', async () => {
  const { ask, readings, settle, close } = await slowApp();
  const first = ask('remote.ask', { project: '/work/rooms' });
  await settle();
  close();
  assert.equal(readings[0].signal.aborted, true);
  assert.equal((await first).ok, false);
  assert.equal((await ask('remote.open', { id: 'release' })).ok, false, 'nothing of it is kept');
  const next = ask('remote.ask', { project: '/work/rooms' });
  await settle();
  assert.equal(readings[1].signal.aborted, false);
  readings[1].finish();
  assert.equal((await next).ok, true);
});

test('without a delivery file that can be read nothing is asked, and it is not called a missing name', async () => {
  for (const text of [null, '{', '{"schema":"tenant.v9"}']) {
    const { ask, given } = await app({ text });
    await ask('project.choose');
    const { data } = await ask('remote.ask', { project: '/work/rooms' });
    assert.deepEqual([data.state, data.environments, given], ['no-file', [], []], String(text));
  }
});

test('a program is stopped by its time and by the person, also one that does not want to', { skip: process.platform === 'win32' && 'the stand-in is a shell script' }, async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'stubborn-'));
  try {
    const program = path.join(root, 'gh');
    // It ends by itself after five seconds, so a test that fails leaves nothing behind.
    await writeFile(program, '#!/bin/sh\ntrap "" TERM\necho $$ > "$1"\nfor i in 1 2 3 4 5 6 7 8 9 10; do sleep 0.5; done\necho > "$1.by-itself"\n');
    await chmod(program, 0o700);
    const start = (name, more) => run(program, [path.join(root, name)], { cwd: root, env: { PATH: '/usr/bin:/bin' }, timeoutMs: 20_000, ...more });
    const isThere = (name) => { try { return process.kill(Number(readFileSync(path.join(root, name), 'utf8')), 0); } catch { return false; } };
    const late = await start('late', { timeoutMs: 1500 });
    assert.deepEqual([late.code, late.reason, isThere('late')], [null, 'timeout', false]);
    const stop = new AbortController();
    const going = start('left', { signal: stop.signal });
    await until('the program has started', () => isThere('left'));
    stop.abort();
    const left = await going;
    assert.deepEqual([left.code, left.reason, isThere('left')], [null, 'stopped', false]);
    for (const name of ['late', 'left']) assert.equal(existsSync(path.join(root, `${name}.by-itself`)), false, `${name} was waited for`);
    assert.equal((await start('never', { signal: stop.signal })).reason, 'stopped');
    assert.equal(existsSync(path.join(root, 'never')), false, 'it was not even started');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('nothing but a page of that project can come out of an id', () => {
  for (const id of ['waiting.701', 'waiting.9-9', 'waiting.', 'https://a.example', 'constructor', undefined, 5]) assert.equal(pageOf(EXAMPLE, id), null, String(id));
  const tagged = (version) => pageOf({ ...EXAMPLE, release: { ...EXAMPLE.release, version } }, 'release');
  assert.equal(tagged('@scope/a?b#c'), 'https://github.com/acme/room-booking/releases/tag/%40scope%2Fa%3Fb%23c');
  for (const wrong of ['..', '.', '', null, '\uD800']) assert.equal(tagged(wrong), null, String(wrong));
  assert.equal(pageOf({ ...EXAMPLE, state: 'offline', release: null, waiting: null }, 'release'), null);
});

test('it is asked when the person asks, replaced whole, and gone with the project', async () => {
  const asked = [];
  const replies = [EXAMPLE, { ...EXAMPLE, ended: 'signed-out' }, { ...EXAMPLE, state: 'offline', release: null, environments: [], waiting: null }];
  const projects = [{ name: 'rooms', path: '/work/rooms' }, { name: 'other', path: '/work/other' }];
  const session = createSession({
    parts: PARTS,
    ask: async (name, request) => {
      if (name === 'remote.ask') { asked.push(request); return { ok: true, data: replies.shift() }; }
      if (name === 'project.choose') return { ok: true, data: projects.shift() };
      return { ok: false, error: 'unexpected' };
    },
  });
  await session.chooseProject();
  assert.deepEqual([asked, session.getState().remote], [[], null], 'opening a project asks the platform nothing');
  await session.askRemote();
  assert.deepEqual([asked, session.getState().remote, session.getState().status.key], [[{ project: '/work/rooms' }], EXAMPLE, 'remote.state.read']);
  await session.askRemote();
  assert.equal(session.getState().status.key, 'remote.ended.signed-out', 'a reading that broke off is not said to be whole');
  await session.askRemote();
  assert.deepEqual([session.getState().remote.state, session.getState().remote.environments], ['offline', []]);
  await session.chooseProject();
  assert.equal(session.getState().remote, null);
});

test('the number in the menu is of the file as it is now, and a reading brings the file that it read', async () => {
  let text = deliveryText();
  const answers = { 'project.choose': () => ({ name: 'rooms', path: '/work/rooms' }), 'delivery.read': () => readDelivery(text), 'remote.ask': () => EXAMPLE };
  const session = createSession({ parts: PARTS, ask: async (name) => (answers[name] ? { ok: true, data: answers[name]() } : { ok: false, error: 'unexpected' }) });
  const approvals = PARTS.find(({ id }) => id === 'approvals');
  const count = () => approvals.count(session.getState());
  await session.chooseProject();
  await session.askRemote();
  assert.equal(count(), 1);
  for (const [name, changed] of Object.entries(CHANGED)) {
    text = changed;
    await session.show('cycle');
    assert.equal(count(), 0, name);
    text = deliveryText();
    await session.askRemote();
    assert.equal(count(), 1, `${name}: the reading read the file as it is, so the page has it too`);
  }
});

test('the log tells a reading from one that did not come', () => {
  const said = (state, ended = null) => { const { outcome, reason } = outcomeOf({ ok: true, data: { ...EXAMPLE, state, ended } }); return [outcome, reason]; };
  assert.deepEqual(said('read'), ['done', null]);
  for (const ended of ['limit', 'signed-out', 'offline', 'unfinished']) assert.deepEqual(said('read', ended), ['refused', ended], 'it broke off');
  for (const state of ['no-file', 'no-repository', 'no-program', 'signed-out', 'no-access', 'offline', 'limit', 'unfinished']) assert.deepEqual(said(state), ['refused', state]);
  assert.deepEqual(said('unreadable'), ['unknown', null]);
});

test('a real program is started and its answer read, with the words that it was given', { skip: process.platform === 'win32' && 'the stand-in is a shell script' }, async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'gh-'));
  try {
    await mkdir(path.join(root, 'bin'));
    const program = path.join(root, 'bin', 'gh');
    const HEAD = 'HTTP/2.0 200 OK\\r\\nX-Ratelimit-Remaining: 9\\r\\n\\r\\n';
    await writeFile(program, `#!/bin/sh\nfor last; do :; done\nprintf '%s\\n' "$*" >> "$HOME/asked"\ncase "$last" in\n  */acme/room-booking) printf '${HEAD}{"full_name":"acme/room-booking"}';;\n  */releases/latest) printf 'HTTP/2.0 404 Not Found\\r\\n\\r\\n{}'; exit 1;;\n  */tags*|*/deployments*) printf '${HEAD}[]';;\n  *) printf '${HEAD}{"total_count":0,"workflow_runs":[]}';;\nesac\n`);
    await chmod(program, 0o700);
    const describe = async () => ({ env: { HOME: root, PATH: '/usr/bin:/bin' }, searchPath: path.dirname(program), platform: process.platform, home: root, files, run });
    const reading = await createRemote({ describe, env: {} }).read({ repository: 'acme/room-booking', environments: [{ id: 'live', remoteName: 'live $(id)' }] });
    assert.deepEqual([reading.state, reading.release.state, reading.environments[0].state, reading.waiting.state], ['read', 'none', 'none', 'none']);
    const asked = (await readFile(path.join(root, 'asked'), 'utf8')).trim().split('\n');
    assert.equal(asked.length, 5);
    assert.ok(asked.some((line) => line.endsWith('environment=live%20%24(id)&per_page=31')));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
