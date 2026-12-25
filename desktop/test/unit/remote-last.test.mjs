/** Which deployment succeeded last, when a reading stops, and how much one reading may ask. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import words from '../../src/parts/remote/words.mjs';
import { ANSWERS, deployment, ended, NOW, PATHS, platform, printed, REPOSITORY, status } from '../github.mjs';

const FACTS = { repository: REPOSITORY, environments: [{ id: 'live', remoteName: 'production' }] };
const at = (day, time = '10:00:00') => `2026-12-${day}T${time}Z`;
/** Each one is `[letter of the commit, when it was made, ...[state, when]]`. */
const answersFor = (...made) => ({
  [PATHS.deployments('production')]: made.map(([letter, when], i) => deployment(100 + i, 'production', letter, when)),
  ...Object.fromEntries(made.map(([, , ...states], i) => [PATHS.statuses(100 + i), states.map(([state, when], n) => status(10 * i + n + 1, state, when))])),
});
const reader = (made, more) => platform({ ...more, changes: { ...answersFor(...made), ...more?.changes } });
async function liveAfter(...made) {
  const { last, later, more, checks } = (await reader(made).read(FACTS)).environments[0];
  return [last && [last.commit[0], last.at, last.inactive], later && later.state, more, checks !== null];
}
const NOT_KNOWN = [null, null, true, false];

test('the last one is the one that succeeded last, also when it was made before another', async () => {
  const waited = ['a', at(21), ['waiting', at(21)], ['success', at(23)]];
  assert.deepEqual(await liveAfter(waited, ['b', at(22), ['success', at(22, '10:05:00')]]), [['a', at(23), false], null, false, true]);
  assert.deepEqual(await liveAfter(waited, ['b', at(22), ['success', at(22, '10:05:00')], ['inactive', at(23)]]), [['a', at(23), false], null, false, true]);
  assert.deepEqual(await liveAfter(['b', at(22), ['success', at(22)], ['inactive', at(23)]], waited), [['a', at(23), false], null, false, true], 'in any order');
  assert.deepEqual(await liveAfter(['a', at(21), ['waiting', at(21)]], ['b', at(22), ['success', at(22)]]), [['b', at(22), false], null, false, true], 'one that still waits did not succeed');
});

test('when the order is not certain the last one is not known, and no version is given', async () => {
  const same = [['a', at(21), ['success', at(23)]], ['b', at(22), ['success', at(23)]]];
  assert.deepEqual(await liveAfter(...same), NOT_KNOWN, 'two in the same second');
  assert.deepEqual(await liveAfter(same[0], ['a', at(22), ['success', at(23)]]), [['a', at(23), false], null, false, true], 'the same commit is the same version');
  assert.deepEqual(await liveAfter(['a', at(21), ['success', at(21)], ['failure', at(21)]]), NOT_KNOWN, 'a success and a failure in the same second');
  assert.deepEqual(await liveAfter(['a', at(20), ['success', at(23)], ['failure', at(24)]], ['b', at(21), ['success', at(22)]]), NOT_KNOWN, 'another one had succeeded after it, and then went wrong');
  assert.deepEqual(await liveAfter(['a', '2026-08-01T10:00:00Z', ['success', '2026-08-01T10:00:00Z']], ['b', '2026-08-02T10:00:00Z', ['inactive', at('01')]]), NOT_KNOWN, 'the platform forgot the states of that time');
  const many = Array.from({ length: 100 }, (_, i) => ['in_progress', at(21, `10:${String(Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}`)]);
  assert.deepEqual(await liveAfter(['a', at(21), ...many], ['b', at(20), ['success', at(20)]]), NOT_KNOWN, 'more states than were read');
});

test('with more deployments than were read, an older one may have succeeded later', async () => {
  const list = Array.from({ length: 31 }, (_, i) => ['a', at(10, `10:00:${10 + i}`), ['success', at(10, `10:00:${10 + i}`)]]);
  assert.deepEqual(await liveAfter(...list), NOT_KNOWN, 'the one more that is asked for says that there are more than thirty');
  assert.deepEqual(await liveAfter(...list.slice(1)), [['a', at(10, '10:00:40'), false], null, false, true], 'thirty are all read');
  const it = reader(Array.from({ length: 40 }, (_, i) => ['a', at(10), ['success', at(10, `10:00:${10 + i}`)]]));
  await it.read(FACTS);
  assert.equal(it.asked().filter((path) => path.includes('/statuses')).length, 0, 'their states would say nothing, so they are not asked for');
});

test('a time in another form is not a time', async () => {
  for (const wrong of ['approved 2026', '1', '<img src=x> 1 Jan 2026', '2026-12-20', 'x2026-12-20T10:00:00Z', '2026-13-40T10:00:00Z']) {
    assert.equal((await reader([['a', wrong, ['success', at(20)]]]).read(FACTS)).environments[0].state, 'unreadable', wrong);
  }
});

test('a reading that is stopped asks nothing more', async () => {
  const stop = new AbortController();
  const answers = { [PATHS.release]: () => { stop.abort(); return printed(200, ANSWERS[PATHS.release]); } };
  const it = platform({ changes: answers });
  const reading = await it.read(undefined, stop.signal);
  assert.ok(it.started.length <= 5, `${it.started.length} started`);
  assert.ok(reading.environments.every(({ state }) => state === 'unfinished'));
  assert.ok(it.started.every(({ signal }) => signal === stop.signal), 'the program that is going is stopped as well');
  const before = platform();
  await before.read(undefined, AbortSignal.abort());
  assert.equal(before.started.length, 0);
});

test('one reading has a most of questions, and asks none twice', async () => {
  const names = Array.from({ length: 50 }, (_, i) => `e${i}`);
  const failed = [status(1, 'failure', at(20))];
  const changes = Object.assign({}, ...names.map((name, i) => {
    const list = Array.from({ length: 9 }, (_, n) => deployment(1000 * (i + 1) + n, name, 'a', at(20)));
    return { [PATHS.deployments(name)]: list, ...Object.fromEntries(list.map(({ id }) => [PATHS.statuses(id), failed])) };
  }));
  const it = platform({ changes });
  const reading = await it.read({ repository: REPOSITORY, environments: names.map((name) => ({ id: name, remoteName: name })) });
  assert.equal(it.started.length, 150);
  assert.deepEqual([reading.ended, reading.environments.at(-1).state], ['unfinished', 'unfinished']);
  const same = platform();
  await same.read({ repository: REPOSITORY, environments: names.map((name) => ({ id: name, remoteName: 'production' })) });
  assert.equal(new Set(same.asked()).size, same.started.length);
});

test('five environments with thirty deployments each: every one says a version that is right, or that it was not read to the end', async () => {
  const names = ['e0', 'e1', 'e2', 'e3', 'e4'];
  const changes = Object.assign({}, ...names.map((name, i) => {
    const list = Array.from({ length: 30 }, (_, n) => deployment(1000 * (i + 1) + n, name, 'a', at(10, `10:00:${10 + n}`)));
    return { [PATHS.deployments(name)]: list, ...Object.fromEntries(list.map(({ id, created_at: when }) => [PATHS.statuses(id), [status(id, 'success', when)]])) };
  }));
  const it = platform({ changes });
  const reading = await it.read({ repository: REPOSITORY, environments: names.map((name) => ({ id: name, remoteName: name })) });
  assert.equal(it.started.length, 150);
  assert.deepEqual([reading.state, reading.ended, reading.release.state], ['read', 'unfinished', 'read']);
  const seen = reading.environments.map(({ state, last, checks }) => [state, last && last.at, checks && checks.state]);
  const whole = seen.filter(([state]) => state === 'read');
  assert.ok(whole.length >= 1 && whole.length < 5, `${whole.length} read to the end`);
  for (const [, when, checks] of whole) assert.deepEqual([when, checks], [at(10, '10:00:39'), 'unfinished'], 'the checks are asked for last, so they are the first to be missing');
  for (const one of seen.filter(([state]) => state !== 'read')) assert.deepEqual(one, ['unfinished', null, null]);
  assert.match(words.en[`remote.ended.${reading.ended}`], /^Read in part: there was too much to ask/);
  assert.match(words.it[`remote.ended.${reading.ended}`], /^Letto in parte: le domande erano troppe/);
});

test('what waits belongs to every environment with that name', async () => {
  const reading = await platform().read({ repository: REPOSITORY, environments: [{ id: 'eu', remoteName: 'production' }, { id: 'us', remoteName: 'production' }] });
  assert.deepEqual(reading.waiting.items.map(({ environments }) => environments), [['eu', 'us']]);
});

test('a name that the file does not say well is not replaced by another', async () => {
  const it = platform();
  const reading = await it.read({ repository: REPOSITORY, environments: [{ id: 'live', remoteName: null }] });
  assert.deepEqual([reading.environments[0].state, reading.environments[0].name], ['unreadable', null]);
  assert.ok(!it.asked().some((path) => path.includes('deployments?')));
});

test('whether the tags were read is said apart from a commit without one', async () => {
  const versions = async (answer) => (await platform({ changes: { [PATHS.tags]: answer } }).read()).versions;
  assert.deepEqual([await versions([]), await versions(() => printed(403, {})), await versions(() => ended(null, 'timeout')), await versions([{ name: 5 }])], ['read', 'no-access', 'unfinished', 'unreadable']);
  assert.equal((await platform().read()).at, NOW);
});
