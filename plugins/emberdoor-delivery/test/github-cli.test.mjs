// Reading through the person's own `gh`: the credential stays there, and only GET is ever asked.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';

import { createGhSend } from '../lib/adapters/github-cli.mjs';
import { read } from '../lib/read.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { MARKER_TOKEN, cleanTemps, project } from './fixtures/project.mjs';
import { fakeTime } from './fixtures/server.mjs';
import { github } from './fixtures/github.mjs';

after(cleanTemps);

const URL_X = 'https://api.github.com/repos/acme/shop/issues?state=all&page=1';
const asked = { method: 'GET', headers: { accept: 'application/json', authorization: `Bearer ${MARKER_TOKEN}` }, timeoutMs: 1000 };
const answering = (result, seen = []) => ({ seen, spawn: (...a) => { seen.push(a); return result; } });

test('it asks with GET, on github.com, with a list of arguments, and passes no credential on', async () => {
  const { seen, spawn } = answering({ status: 0, stdout: 'HTTP/2.0 200 OK\nX-Ratelimit-Remaining: 9\r\n\r\n{"a":"b\\n\\nc"}' });
  const r = await createGhSend({ env: { PATH: 'x', GH_DEBUG: 'api', GH_FORCE_TTY: '1' }, spawn })(URL_X, asked);
  assert.deepEqual([r.status, r.headers.get('x-ratelimit-remaining'), await r.json()], [200, '9', { a: 'b\n\nc' }]);
  const [program, args, options] = seen[0];
  assert.equal(program, 'gh');
  assert.deepEqual(args.slice(0, 6), ['api', '--method', 'GET', '--include', '--hostname', 'github.com']);
  assert.equal(args.at(-1), 'repos/acme/shop/issues?state=all&page=1');
  assert.ok(!JSON.stringify(seen).includes(MARKER_TOKEN));
  assert.deepEqual([options.shell, options.env.GH_DEBUG, options.env.GH_FORCE_TTY, options.env.GH_PROMPT_DISABLED], [undefined, undefined, undefined, '1']);
});

test('a write is refused before anything is started, and so is another host', async () => {
  const { seen, spawn } = answering({ status: 0, stdout: '' });
  const send = createGhSend({ env: {}, spawn });
  for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) await assert.rejects(send(URL_X, { ...asked, method }), /only reads/);
  await assert.rejects(send('https://example.org/x', asked), /github.com only/);
  assert.equal(seen.length, 0);
});

test('not installed, not signed in, an error of the platform, silence', async () => {
  const outcome = (result) => createGhSend({ env: {}, spawn: () => result })(URL_X, asked);
  await assert.rejects(outcome({ error: { code: 'ENOENT' } }), (e) => /not installed/.test(e.reason.text));
  await assert.rejects(outcome({ status: 4, stdout: '', stderr: MARKER_TOKEN }), (e) => /not signed in/.test(e.reason.text) && !e.reason.text.includes(MARKER_TOKEN));
  assert.equal((await outcome({ status: 1, stdout: 'HTTP/2.0 404 Not Found\r\n\r\n{}' })).status, 404);
  await assert.rejects(outcome({ status: 1, stdout: '' }), (e) => e.reason === undefined);
  await assert.rejects(outcome({ error: { code: 'ETIMEDOUT' } }), { name: 'TimeoutError' });
});

test('a whole read through gh, with no delivery file: every start is a GET, and roles are not known', async () => {
  const routes = github();
  const seen = [];
  const spawn = (program, args) => {
    seen.push([program, ...args]);
    const a = routes(`GET /${args.at(-1)}`) ?? { status: 404, json: {} };
    return { status: a.status === 200 ? 0 : 1, stdout: `HTTP/2.0 ${a.status} X\r\n\r\n${JSON.stringify(a.json)}` };
  };
  const clock = fakeTime();
  const r = await read({ root: project(), kernel, env: {}, now: clock.now, http: { spawn, client: { now: clock.now, sleep: clock.sleep } } }, { repository: 'acme/shop' });
  assert.equal(r.exitCode, 0, JSON.stringify(r.gaps));
  assert.deepEqual([r.source.through, r.tenant, r.environments.map((e) => e.role)], ['gh', null, [null, null]]);
  assert.equal(r.tasks.length, 5);
  assert.ok(seen.length > 10 && seen.every((s) => s[0] === 'gh' && s[3] === 'GET'));
});
