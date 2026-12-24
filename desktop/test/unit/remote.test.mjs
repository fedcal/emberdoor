/** What the platform says of a project: read on request, through the person's own program, and never more than it said. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ANSWERS, check, checks, deployment, ended, FACTS, NOW, PATHS, pathOf, platform, printed, REPOSITORY, status, statuses } from '../github.mjs';

const EXAMPLE = JSON.parse(readFileSync(new URL('../remote.fixture.json', import.meta.url), 'utf8'));
const environmentOf = (reading, id) => reading.environments.find((one) => one.id === id);
const refuse = (code, body = { message: 'x' }, headers) => () => printed(code, body, headers);
const read = (changes, more) => platform({ changes, ...more }).read();

test('the reading of a project is the one that the pages are drawn from', async () => {
  assert.deepEqual(await platform().read(), EXAMPLE);
});

test('upper and lower case do not make another environment, as the platform has it', async () => {
  const there = { [PATHS.deployments('production')]: [{ ...ANSWERS[PATHS.deployments('production')][0], environment: 'Production' }], [PATHS.pending(701)]: [{ ...ANSWERS[PATHS.pending(701)][0], environment: { id: 31, name: 'Production' } }] };
  const reading = await read(there);
  assert.deepEqual(reading.environments, EXAMPLE.environments, 'the deployments are found');
  assert.deepEqual(reading.waiting.items, [{ ...EXAMPLE.waiting.items[0], name: 'Production' }], 'and what waits is on its step');});

/** Failure, what the top of the reading says, and until when. */
const TOP = [
  ['no program', { programs: [] }, 'no-program'],
  ['the program is not signed in', { answer: () => ended(4) }, 'signed-out'],
  ['the sign-in is no longer good', { answer: refuse(401) }, 'signed-out'],
  ['no access, or no such repository', { answer: refuse(404) }, 'no-access'],
  ['refused', { answer: refuse(403) }, 'no-access'],
  ['no answer', { answer: () => ended(1) }, 'offline'],
  ['the program was stopped by the clock', { answer: () => ended(null, 'timeout') }, 'unfinished'],
  ['the program does not start', { answer: () => ended(null, 'EACCES') }, 'unfinished'],
  ['the platform is in trouble', { answer: refuse(502, '<html>') }, 'unfinished'],
  ['too much was printed', { answer: () => ended(null, 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') }, 'unreadable'],
  ['not what is expected', { answer: refuse(200, '<html>') }, 'unreadable'],
  ['a list in place of a repository', { answer: refuse(200, []) }, 'unreadable'],
  ['a repository with another kind of name', { answer: refuse(200, { full_name: '../../user' }) }, 'unreadable'],
  ['the version of the platform is gone', { answer: refuse(410) }, 'unreadable'],
  ['the limit, with its end', { answer: refuse(403, {}, { 'x-ratelimit-remaining': '0', 'X-RateLimit-Reset': '1798135149' }) }, 'limit', '2026-12-24T17:59:09.000Z'],
  ['the limit, with a wait', { answer: refuse(429, {}, { 'Retry-After': '60' }) }, 'limit', '2026-12-24T18:01:00.000Z'],
  ['the limit, with no end', { answer: refuse(429) }, 'limit', null],
  ['the second limit, said in words only', { answer: refuse(403, { message: 'You have exceeded a secondary rate limit.' }) }, 'limit', null],
  ['a wait of thirty years', { answer: refuse(429, {}, { 'Retry-After': '999999999' }) }, 'limit', null],
  ['a wait that is not a number', { answer: refuse(429, {}, { 'Retry-After': '9'.repeat(400) }) }, 'limit', null],
];

test('each way of failing at the first question has its own state, and nothing else is asked', async () => {
  for (const [name, { answer, programs }, state, until = null] of TOP) {
    const it = platform({ programs, changes: { [PATHS.repository]: answer } });
    const reading = await it.read();
    assert.deepEqual(reading, { platform: 'GitHub', repository: REPOSITORY, asked: null, at: NOW, state, ended: null, until, versions: null, release: null, environments: [], waiting: null }, name);
    assert.equal(it.started.length, programs ? 0 : 1, name);
    assert.ok(!JSON.stringify(reading).includes('planted'), name);
  }
});

test('a project that names no repository there is not asked about', async () => {
  for (const facts of [{ repository: null, environments: [] }, { environments: [] }, { ...FACTS, repository: null }]) {
    const it = platform();
    assert.deepEqual([(await it.read(facts)).state, it.started.length], ['no-repository', 0]);
  }
});

test('one part that fails leaves the others, and says how it failed', async () => {
  for (const [state, answer] of [['no-access', refuse(403)], ['unreadable', refuse(200, { not: 'it' })], ['unfinished', () => ended(null, 'timeout')], ['unfinished', refuse(502)]]) {
    const release = await read({ [PATHS.release]: answer });
    assert.deepEqual([release.state, release.release, release.environments], ['read', { state, version: null, at: null }, EXAMPLE.environments], state);
    const waiting = await read({ [PATHS.waiting]: answer });
    assert.deepEqual([waiting.waiting, waiting.release], [{ state, more: false, items: [] }, EXAMPLE.release], state);
    const one = await read({ [PATHS.deployments('production')]: answer });
    assert.deepEqual(environmentOf(one, 'produzione'), { id: 'produzione', name: 'production', state, more: false, last: null, later: null, checks: null }, state);
    assert.deepEqual(environmentOf(one, 'sviluppo'), EXAMPLE.environments[0], state);
    const result = await read({ [PATHS.statuses(21)]: answer });
    assert.deepEqual([environmentOf(result, 'produzione').state, environmentOf(result, 'produzione').last], [state, null], state);
    for (const path of [PATHS.checks('a'), PATHS.status('a')]) {
      const { checks: made, last } = environmentOf(await read({ [path]: answer }), 'produzione');
      assert.deepEqual([made, last.version], [{ state, result: null, passed: 0, failed: 0, running: 0, skipped: 0, unclear: 0 }, 'v1.4.0'], state);
    }
    const tags = await read({ [PATHS.tags]: answer });
    assert.deepEqual([environmentOf(tags, 'produzione').last.version, environmentOf(tags, 'produzione').last.commit], [null, 'a'.repeat(40)], 'without the tags there is the commit');
  }
});

test('no release is not a refusal: the repository was read a moment before', async () => {
  assert.deepEqual((await read({ [PATHS.release]: refuse(404) })).release, { state: 'none', version: null, at: null });
});

test('after a limit, a sign-out or no answer nothing more is started', async () => {
  for (const [answer, why, until] of [[refuse(429, {}, { 'Retry-After': '60' }), 'limit', '2026-12-24T18:01:00.000Z'], [refuse(401), 'signed-out', null], [() => ended(4), 'signed-out', null], [() => ended(1), 'offline', null]]) {
    const it = platform({ changes: { [PATHS.release]: answer } });
    const reading = await it.read();
    assert.deepEqual([reading.state, reading.ended, reading.until, reading.release.state], ['read', why, until, 'unfinished']);
    assert.ok(it.started.length <= 5, `${it.started.length} started`);
    assert.ok(reading.environments.every(({ state, last }) => state === 'unfinished' && last === null));
  }
});

test('the whole reading has one limit of time, and few calls at once', async () => {
  const many = { repository: REPOSITORY, environments: Array.from({ length: 50 }, (_, i) => ({ id: `e${i}`, remoteName: `e${i}` })) };
  const fast = platform();
  await fast.read(many);
  assert.ok(fast.most() <= 4 && fast.most() > 1, `${fast.most()} at once`);
  const slow = platform({ took: 10_000 });
  const reading = await slow.read(many);
  assert.ok(slow.started.length <= 14, `${slow.started.length} started`);
  assert.deepEqual([reading.environments.at(-1).state, reading.ended], ['unfinished', 'unfinished']);
  assert.ok(slow.started.every(({ timeoutMs }) => timeoutMs > 0 && timeoutMs <= 20_000));
  assert.ok(slow.started.some(({ timeoutMs }) => timeoutMs < 20_000), 'the last ones have only what is left');
});

test('only reading, only these questions, by the full path of the program, and no secret goes in', async () => {
  const it = platform({ env: { GH_TOKEN: 'planted', GITHUB_TOKEN: 'planted', GH_HOST: 'planted', DBUS_SESSION_BUS_ADDRESS: 'unix:path=/run/bus' } });
  await it.read();
  const ASKED = /^repos\/acme\/room-booking(?:\/releases\/latest|\/tags\?per_page=100|\/actions\/runs\?status=waiting&per_page=10|\/actions\/runs\/\d+\/pending_deployments|\/deployments\?environment=[\w%.~!*'()-]+&per_page=31|\/deployments\/\d+\/statuses\?per_page=100|\/commits\/[0-9a-f]{40}\/(?:check-runs|status)\?per_page=100)?$/;
  assert.deepEqual(it.asked().toSorted(), Object.keys(ANSWERS).toSorted(), 'each question once');
  for (const { file, args, cwd, env, timeoutMs } of it.started) {
    assert.deepEqual(args.slice(0, -1), ['api', '--method', 'GET', '--hostname', 'github.com', '--include', '--header', 'Accept: application/vnd.github+json', '--header', 'X-GitHub-Api-Version: 2026-03-10']);
    assert.match(pathOf(args), ASKED);
    assert.deepEqual([file, cwd, env.DBUS_SESSION_BUS_ADDRESS, env.GH_PROMPT_DISABLED, env.GH_TELEMETRY], ['/a/gh', '/h', 'unix:path=/run/bus', '1', 'false']);
    assert.ok(timeoutMs > 0 && !JSON.stringify([args, env]).includes('planted'));
  }
  assert.equal((await platform({ programs: ['gh.exe'], system: 'win32' }).read()).state, 'read');
  assert.equal((await platform({ programs: ['gh.cmd'], system: 'win32' }).read()).state, 'no-program');
});

test('the name of an environment is a value and never a word of the question', async () => {
  for (const [name, written] of [['a/b', 'a%2Fb'], ['a&per_page=1', 'a%26per_page%3D1'], ['{owner}', '%7Bowner%7D'], ['--method=DELETE', '--method%3DDELETE'], ['../../x?y#z', '..%2F..%2Fx%3Fy%23z']]) {
    const it = platform();
    const reading = await it.read({ repository: REPOSITORY, environments: [{ id: 'one', remoteName: name }] });
    assert.ok(it.asked().includes(`repos/${REPOSITORY}/deployments?environment=${written}&per_page=31`), name);
    assert.equal(reading.environments[0].name, name);
  }
  const broken = platform();
  assert.equal((await broken.read({ repository: REPOSITORY, environments: [{ id: 'one', remoteName: '\uD800' }] })).environments[0].state, 'unreadable');
});

test('what the platform gives goes into the next question only when it is a number or a commit', async () => {
  const good = deployment(21, 'production', 'a', '2026-12-20T11:00:00Z');
  for (const wrong of [{ ...good, id: '21/../../x' }, { ...good, id: -1 }, { ...good, id: 1.5 }, { ...good, sha: 'main' }, { ...good, sha: `${'a'.repeat(40)}/x` }, { ...good, created_at: 'soon' }, null, 'x']) {
    const it = platform({ changes: { [PATHS.deployments('production')]: [wrong] } });
    assert.equal(environmentOf(await it.read(), 'produzione').state, 'unreadable', JSON.stringify(wrong));
    assert.ok(!it.asked().some((path) => path.includes('..') || path.includes('main')));
  }
  for (const wrong of [{ id: 'x', head_sha: 'a'.repeat(40), run_started_at: NOW }, { id: 7, head_sha: 'x', run_started_at: NOW }]) {
    assert.equal((await read({ [PATHS.waiting]: { total_count: 1, workflow_runs: [wrong] } })).waiting.state, 'unreadable');
  }
});

test('a deployment of another name is not taken for this one', async () => {
  for (const name of ['production-eu', 'Production – docs', ' production', 'productıon']) {
    const other = [deployment(21, name, 'a', '2026-12-20T11:00:00Z')];
    assert.equal(environmentOf(await read({ [PATHS.deployments('production')]: other }), 'produzione').state, 'none', name);
  }
});

const AT = ['2026-12-20T01:00:00Z', '2026-12-20T02:00:00Z', '2026-12-20T03:00:00Z'];
/** One environment whose deployments have these states, the oldest first, each a list from the oldest. */
async function productionAfter(...histories) {
  const list = histories.map((_, i) => deployment(100 + i, 'production', 'a', AT[i]));
  const results = histories.map((states, i) => [PATHS.statuses(100 + i), states.map((state, n) => status(n + 1, state, AT[i].replace('00Z', `0${n}Z`)))]);
  return environmentOf(await read({ [PATHS.deployments('production')]: list, ...Object.fromEntries(results) }), 'produzione');
}

test('the last one that succeeded, and a newer one that did not', async () => {
  const short = ({ last, later, more }) => [last && [last.at, last.inactive], later && later.state, more];
  assert.deepEqual(short(await productionAfter(['success'], ['failure'])), [[AT[0], false], 'failure', false]);
  assert.deepEqual(short(await productionAfter(['success'], ['failure'], ['waiting'])), [[AT[0], false], 'waiting', false], 'the newest of those that did not');
  assert.deepEqual(short(await productionAfter(['success'], ['success'])), [[AT[1], false], null, false]);
  assert.deepEqual(short(await productionAfter(['success', 'inactive'])), [[AT[0], true], null, false], 'it succeeded, and is no longer active');
  assert.deepEqual(short(await productionAfter(['success', 'failure'])), [null, 'failure', false], 'the newest state counts');
  assert.deepEqual(short(await productionAfter(['success'], [])), [[AT[0], false], 'unknown', false]);
  assert.deepEqual(short(await productionAfter(['success'], ['inactive'])), [[AT[0], false], null, false], 'a success that the platform forgot is older than 90 days, and this one is not');
  assert.deepEqual(short(await productionAfter(['inactive'])), [null, null, true]);
  assert.deepEqual(short(await productionAfter(['a-new-word'])), [null, 'a-new-word', false]);
});

test('when none of those looked at succeeded and there are older ones, that is said', async () => {
  const list = Array.from({ length: 31 }, (_, i) => deployment(200 + i, 'production', 'a', AT[0]));
  const it = platform({ changes: { [PATHS.deployments('production')]: list, ...Object.fromEntries(list.map(({ id }) => [PATHS.statuses(id), [status(1, 'failure', AT[0])]])) } });
  const one = environmentOf(await it.read(), 'produzione');
  assert.deepEqual([one.state, one.last, one.later, one.more, one.checks], ['read', null, null, true, null]);
});

const madeOn = async (runs, combined = statuses()) => environmentOf(await read({ [PATHS.checks('a')]: runs, [PATHS.status('a')]: combined }), 'produzione').checks;

test('checks have passed only when all of them were seen, and none is in doubt', async () => {
  const resultOf = async (...given) => { const { state, result } = await madeOn(...given); return result ?? state; };
  assert.equal(await resultOf(checks()), 'none', 'the platform says "pending" for a commit with none');
  assert.equal(await resultOf(checks(check('success'), check('neutral'))), 'passed');
  assert.equal(await resultOf(checks(check('skipped'))), 'skipped');
  for (const bad of ['failure', 'timed_out', 'startup_failure']) assert.equal(await resultOf(checks(check('success'), check(null, 'queued'), check(bad))), 'failed', bad);
  for (const state of ['queued', 'in_progress', 'waiting', 'requested', 'pending']) assert.equal(await resultOf(checks(check('success'), check(null, state))), 'running', state);
  for (const doubt of ['cancelled', 'action_required', 'stale', 'a-new-word', null]) assert.equal(await resultOf(checks(check('success'), check(doubt))), 'unclear', String(doubt));
  assert.equal(await resultOf(checks(check('success'), check(null, 'a-new-word'))), 'unclear');
  assert.deepEqual(await madeOn({ ...checks(check('success')), total_count: 140 }), { state: 'read', result: 'unclear', passed: 1, failed: 0, running: 0, skipped: 0, unclear: 139 });
  assert.equal(await resultOf(checks(check('success')), { ...statuses('success'), total_count: 2 }), 'unclear');
  assert.equal(await resultOf(checks(), statuses('success')), 'passed');
  assert.equal(await resultOf(checks(check('success')), statuses('error')), 'failed');
  assert.equal(await resultOf(checks(check('success')), statuses('pending')), 'running');
  for (const wrong of [{ total_count: 1 }, { total_count: 'x', check_runs: [] }, { total_count: 1, check_runs: [null] }]) assert.equal(await resultOf(wrong), 'unreadable');
});

test('one commit in two environments is asked about once', async () => {
  const it = platform({ changes: { [PATHS.deployments('sviluppo')]: [deployment(21, 'sviluppo', 'a', AT[0])] } });
  const reading = await it.read();
  assert.deepEqual(reading.environments[0].checks, reading.environments[2].checks);
  assert.equal(it.asked().filter((path) => path === PATHS.checks('a')).length, 1);
});

const pending = (more) => [{ ...ANSWERS[PATHS.pending(701)][0], ...more }];
test('what waits says for whom, and whether this person can approve only when the platform says so', async () => {
  const item = async (more) => (await read({ [PATHS.pending(701)]: pending(more) })).waiting.items[0];
  assert.deepEqual([(await item({ current_user_can_approve: false })).mine, (await item({ current_user_can_approve: undefined })).mine, (await item({ current_user_can_approve: 'yes' })).mine], [false, null, null]);
  assert.deepEqual([(await item({ reviewers: [], wait_timer: 30 })).reason, (await item({ reviewers: [], wait_timer: 0 })).reason, (await item({ wait_timer: 30 })).reason], ['timer', 'other', 'review']);
  assert.deepEqual([(await item({ environment: { id: 9, name: 'elsewhere' } })).environments, (await item({ environment: { id: 9, name: 'elsewhere' } })).name], [[], 'elsewhere']);
});

test('nothing waits only when everything was seen', async () => {
  const waiting = async (changes) => (await read(changes)).waiting;
  assert.deepEqual(await waiting({ [PATHS.waiting]: { total_count: 0, workflow_runs: [] } }), { state: 'none', more: false, items: [] });
  assert.deepEqual(await waiting({ [PATHS.pending(701)]: [] }), { state: 'read', more: false, items: [] });
  assert.equal((await waiting({ [PATHS.waiting]: { ...ANSWERS[PATHS.waiting], total_count: 40 } })).more, true);
  for (const answer of [refuse(404), refuse(502), refuse(200, [{}]), refuse(200, 'x')]) assert.deepEqual(await waiting({ [PATHS.pending(701)]: answer }), { state: 'read', more: true, items: [] });
  assert.equal((await waiting({ [PATHS.waiting]: { workflow_runs: [] } })).state, 'unreadable');
});

test('a version is a tag on that very commit, and with several the one of the release or none', async () => {
  const tags = (...names) => ({ [PATHS.tags]: names.map((name) => ({ name, commit: { sha: 'a'.repeat(40) } })) });
  const versionWith = async (changes) => environmentOf(await read(changes), 'produzione').last.version;
  assert.equal(await versionWith(tags('v1')), 'v1');
  assert.equal(await versionWith(tags('v1', 'v1.4.0')), 'v1.4.0');
  assert.equal(await versionWith(tags('v1', 'stable')), null);
  assert.equal(await versionWith(tags()), null);
});

test('a project that has moved is shown with the name it has now', async () => {
  const names = async (present) => { const { repository, asked } = await read({ [PATHS.repository]: { full_name: present } }); return [repository, asked]; };
  assert.deepEqual(await names('mallory/other'), ['mallory/other', REPOSITORY], 'and with the name that the file has');
  assert.deepEqual(await names('Acme/Room-Booking'), ['Acme/Room-Booking', null], 'capitals are not another name');
});
