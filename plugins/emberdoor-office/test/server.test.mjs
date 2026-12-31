/** The local server: this machine only, one key for each run, nothing outside the list, and it ends by itself. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { test } from 'node:test';
import { SERVED } from '../lib/live.mjs';
import { refusal, startServer } from '../lib/server.mjs';
import { SILENT_MS, silent, switchedOff } from '../lib/still-on.mjs';
import { emptyTimeline, feed } from '../lib/timeline.mjs';
import { readEvents } from '../lib/record.mjs';
import { apply, emptyOffice } from '../lib/office.mjs';
import { at, dataFolder, hook, payload, PLUGIN, recordOf } from './helpers.mjs';
import { ask, hear, open } from './serve.mjs';

const OFFICE = path.join(PLUGIN, 'scripts', 'office.mjs');
const line = (seconds, event, more = {}) => `${JSON.stringify({ v: 1, ts: at(seconds), event, session_id: 's-1', ...more })}\n`;

test('it listens on this machine only, and refuses another address', async (t) => {
  const server = await open(t, { data: dataFolder(t) });
  assert.equal(server.address, '127.0.0.1');
  for (const host of ['0.0.0.0', '::', '192.168.1.4', 'localhost', '']) await assert.rejects(startServer({ route: () => false, host }), { code: 'NOT_LOOPBACK' }, host);
  const run = spawnSync(process.execPath, [OFFICE, '--data', dataFolder(t), '--host', '0.0.0.0'], { encoding: 'utf8', timeout: 20_000 });
  assert.deepEqual([run.status, run.stderr.trim()], [2, 'This server listens on 127.0.0.1 only.']);
});

test('a wrong Host, Origin or key is refused, on the page and on the stream', async (t) => {
  const server = await open(t, { data: dataFolder(t) });
  const host = `127.0.0.1:${server.port}`;
  assert.equal((await ask(server)).status, 200);
  assert.equal((await ask(server, '', { headers: { Origin: `http://${host}` } })).status, 200);
  const wrong = [
    { headers: { Host: 'office.example' } }, { headers: { Host: `office.example:${server.port}` } }, { headers: { Host: '127.0.0.1:1' } },
    { headers: { Origin: 'https://office.example' } }, { headers: { Origin: 'null' } }, { headers: { Origin: `https://${host}` } }, { headers: { Origin: '' } }, { headers: { 'Sec-Fetch-Site': 'cross-site' } },
    { key: 'x' }, { key: '' }, { key: `${server.url.split('/')[3]}x` }, { key: server.url.split('/')[3].slice(0, -1) },
  ];
  for (const place of ['', 'events', 'installed', 'page.mjs']) for (const one of wrong) assert.equal((await ask(server, place, one)).status, 403, `${place} ${JSON.stringify(one)}`);
});

test('each run has its own key, and the refusal does not say it', async (t) => {
  const [one, other] = [await open(t, { data: dataFolder(t) }), await open(t, { data: dataFolder(t) })];
  const key = one.url.split('/')[3];
  assert.ok(key.length >= 32);
  assert.notEqual(key, other.url.split('/')[3]);
  assert.ok(!(await ask(one, '', { key: 'x' })).text.includes(key));
});

test('it shows and never acts: no method but GET, and no file outside the list', async (t) => {
  const server = await open(t, { data: dataFolder(t) });
  for (const method of ['POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS']) assert.equal((await ask(server, '', { method })).status, 405, method);
  for (const place of ['../package.json', '..%2f..%2fREADME.md', 'lib/record.mjs', 'lib/server.mjs', 'constructor', 'hooks/hooks.json', 'events.jsonl', '%00']) assert.equal((await ask(server, place)).status, 404, place);
  for (const file of SERVED) assert.ok(fs.existsSync(path.join(PLUGIN, file)), file);
});

test('every answer has the policy that keeps the page from asking anybody else', async (t) => {
  const server = await open(t, { data: dataFolder(t) });
  for (const place of ['', 'page.css', 'page.mjs', 'nothing-here']) {
    const { headers } = await ask(server, place);
    assert.match(headers['content-security-policy'], /^default-src 'self';/);
    assert.doesNotMatch(headers['content-security-policy'], /unsafe|\*|https?:|data:|blob:/);
    assert.deepEqual([headers['x-content-type-options'], headers['referrer-policy'], headers['cache-control']], ['nosniff', 'no-referrer', 'no-store']);
    assert.equal(headers['access-control-allow-origin'], undefined);
  }
});

test('a port that is taken is said with its number, and nothing is opened', async (t) => {
  const other = net.createServer().listen(0, '127.0.0.1');
  await new Promise((resolve) => { other.once('listening', resolve); });
  t.after(() => other.close());
  const run = spawnSync(process.execPath, [OFFICE, '--data', dataFolder(t), '--port', String(other.address().port)], { encoding: 'utf8', timeout: 20_000 });
  assert.equal(run.status, 2);
  assert.match(run.stderr, new RegExp(`Port ${other.address().port} is already used`));
  for (const wrong of [['--port', '99999'], ['--port', 'x'], ['--idle-minutes', '0'], ['--nothing', '1'], ['--port']]) assert.equal(spawnSync(process.execPath, [OFFICE, '--data', '/nowhere', ...wrong], { timeout: 20_000 }).status, 2, wrong.join(' '));
});

test('it closes by itself when nobody looks, when its folder is deleted, and when the plugin is switched off', async (t) => {
  let said = null;
  await startServer({ route: () => false, idleMs: 60, onStop: (why) => { said = why; } });
  await new Promise((resolve) => { setTimeout(resolve, 400); });
  assert.equal(said, 'nobody was looking');
  for (const [end, reason] of [[(d) => fs.rmSync(d.data, { recursive: true }), /data folder was deleted/], [(d) => fs.writeFileSync(path.join(d.home, 'settings.json'), JSON.stringify({ enabledPlugins: { 'emberdoor-office@emberdoor': false } })), /switched off/]]) {
    const dirs = { data: dataFolder(t), home: dataFolder(t) };
    const child = spawn(process.execPath, [OFFICE, '--data', dirs.data], { env: { ...process.env, CLAUDE_CONFIG_DIR: dirs.home }, stdio: ['ignore', 'pipe', 'inherit'] });
    let out = '';
    child.stdout.on('data', (d) => { if (!out.includes('open on')) setTimeout(() => end(dirs), 50); out += d; });
    const code = await new Promise((resolve) => { child.on('close', resolve); });
    assert.equal(code, 0);
    assert.match(out, reason);
  }
});

test('the last settings file that names the plugin decides whether it is on', (t) => {
  const [home, project] = [dataFolder(t), dataFolder(t)];
  const write = (file, on) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify({ enabledPlugins: { 'emberdoor-office@emberdoor': on, 'other@x': !on } })); };
  assert.equal(switchedOff({ home, project }), false);
  write(path.join(home, 'settings.json'), false);
  assert.equal(switchedOff({ home, project }), true);
  write(path.join(project, '.claude', 'settings.json'), true);
  assert.equal(switchedOff({ home, project }), false);
  write(path.join(project, '.claude', 'settings.local.json'), false);
  assert.equal(switchedOff({ home, project }), true);
});

test('what a hook records reaches the stream, and a reader of the stream has the office of the file', async (t) => {
  const data = dataFolder(t);
  hook(data, payload('SessionStart'));
  const server = await open(t, { data });
  let written = false;
  const records = (messages) => messages.filter((m) => m.name === 'record');
  const messages = await hear(server, (m) => records(m).flatMap((r) => r.data.events).length >= 3, (m) => {
    if (written || records(m).length === 0) return;
    written = true;
    hook(data, payload('SubagentStart', { agent_id: 'a-1', agent_type: 'emberdoor-dev:spring-engineer' }));
    hook(data, payload('PreToolUse', { agent_id: 'a-1', agent_type: 'emberdoor-dev:spring-engineer', tool_name: 'Bash', tool_use_id: 't-1', tool_input: { command: 'SECRET' } }));
  });
  assert.doesNotMatch(JSON.stringify(messages), /SECRET|nobody/);
  const heard = records(messages).reduce((timeline, { data: d }) => feed(d.again ? emptyTimeline() : timeline, d.events), emptyTimeline());
  assert.deepEqual(heard.office, readEvents(data).events.reduce(apply, emptyOffice()));
});

test('the stream goes on when the record is changed for a new one, or is not there yet, and waits for a whole line', async (t) => {
  const data = dataFolder(t);
  const server = await open(t, { data });
  let step = 0;
  const heard = (m) => m.filter((x) => x.name === 'record').flatMap((x) => x.data.events.map((e) => e.event));
  const messages = await hear(server, (m) => heard(m).includes('Stop'), (m) => {
    if (step === 0) { step = 1; const whole = line(0, 'SessionStart'); fs.writeFileSync(recordOf(data), whole.slice(0, 20)); setTimeout(() => fs.appendFileSync(recordOf(data), whole.slice(20)), 80); }
    if (step === 1 && heard(m).includes('SessionStart')) { step = 2; fs.renameSync(recordOf(data), path.join(data, 'events.1.jsonl')); fs.writeFileSync(recordOf(data), line(1, 'Stop')); }
  });
  const last = messages.filter((m) => m.name === 'record').at(-1).data;
  assert.deepEqual([last.again, last.events.map((e) => e.event)], [true, ['SessionStart', 'Stop']]);
});

test('a line that arrives late is put in its place', () => {
  const events = [line(0, 'SubagentStart', { agent_id: 'a' }), line(3, 'PostToolUse', { agent_id: 'a', tool_use_id: 't', tool_name: 'Bash' }), line(1, 'PreToolUse', { agent_id: 'a', tool_use_id: 't', tool_name: 'Bash' })].map((l) => JSON.parse(l));
  const slowly = events.reduce((timeline, e) => feed(timeline, [e]), emptyTimeline());
  assert.deepEqual(slowly, feed(emptyTimeline(), events));
  assert.equal(slowly.office.sessions['s-1'].agents.a.state, 'active');
});

test('the check of a request does not depend on what Node lets through', () => {
  const rules = { key: 'k', port: 80, methods: ['GET'] };
  assert.equal(refusal({ method: 'GET', url: '/k/', headers: {} }, rules), 'host');
  assert.equal(refusal({ method: 'GET', url: '*', headers: { host: '127.0.0.1:80' } }, rules), 'key');
  assert.equal(refusal({ method: 'GET', url: '/k/', headers: { host: 'localhost:80' } }, rules), null);
});

test('a page left open does not keep the office alive when nothing has been recorded for an hour', async (t) => {
  const data = dataFolder(t);
  const home = dataFolder(t);
  fs.writeFileSync(recordOf(data), line(0, 'SessionStart'));
  const clock = { now: Date.now() };
  const ended = silent({ data, now: () => clock.now });
  assert.equal(ended(), null);
  clock.now += SILENT_MS - 1000;
  assert.equal(ended(), null);
  fs.utimesSync(recordOf(data), new Date(clock.now), new Date(clock.now));
  clock.now += 2000;
  assert.equal(ended(), null, 'something was recorded in between');
  clock.now += SILENT_MS;
  assert.equal(ended(), 'nothing was recorded for an hour');
  let why = null;
  const watched = silent({ data, now: () => clock.now });
  const server = await open(t, { data, watch: watched, watchMs: 20, idleMs: 60_000, onStop: (reason) => { why = reason; } });
  const messages = await hear(server, (m) => m.some((x) => x.name === 'record'));
  assert.ok(messages.length > 0);
  const reader = http.get(`${server.url}events`, (response) => { response.resume(); clock.now += SILENT_MS + 1000; });
  await new Promise((resolve) => { reader.on('close', resolve); reader.on('error', resolve); });
  await server.close('unused');
  assert.equal(why, 'nothing was recorded for an hour');
});
