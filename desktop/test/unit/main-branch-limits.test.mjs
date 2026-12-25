/** What a remote, an address or a repository that is not well made can do to the reading of the rules: nothing is left running, and no older or other text is read. */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chmod, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { runProgram as run } from '../../src/computer/tasks/program.mjs';
import { taskRulesOf } from '../../src/core/tasks/rules.mjs';
import { inKernel } from '../repository.mjs';
import { commit, COPIES, described, git, group, HOME, inState, place, put, readerWith, root } from '../task-projects.mjs';

const { RULES } = await import(inKernel('test/task-contract-fixtures.mjs').href);
const TASKS = 'tasks.json';
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const GOOD = json(RULES);
const OTHERS = json({ ...RULES, approvers: { analysis: [{ provider: 'github', accountId: '666' }] } });
const FILES = { [inState(TASKS)]: GOOD };
const POSIX = { skip: process.platform === 'win32' && 'it looks at programs, pipes and scripts as other systems have them' };

const servers = [];
after(() => { for (const server of servers) { server.closeAllConnections(); server.close(); } });
/** A server on this computer that answers with `act`, and how many asked it. */
async function serving(act) {
  const asked = [];
  const server = http.createServer((request, response) => { asked.push(request.url); act(request, response); });
  servers.push(server);
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  return { asked, port: server.address().port };
}
/** The programs of this computer whose command has `text` in it. */
const running = (text) => execFileSync('ps', ['-axww', '-o', 'pid=,args='], { encoding: 'utf8' }).split('\n').filter((line) => line.includes(text));
async function leftWith(text) {
  for (let left = 20; left > 0 && running(text).length > 0; left -= 1) await wait(100);
  return running(text);
}
const pointed = async (address) => { const made = await group(FILES); git(made.project, 'config', 'remote.origin.url', address); return made; };

const REFS = { 'content-type': 'application/x-git-upload-pack-advertisement' };
const line = (text) => `${(text.length + 4).toString(16).padStart(4, '0')}${text}`;
const SERVERS = {
  'a server that says nothing': () => {},
  'a server that never ends': (request, response) => {
    response.writeHead(200, REFS);
    response.write(`${line('# service=git-upload-pack\n')}0000${line(`${'a'.repeat(40)} HEAD\0symref=HEAD:refs/heads/main\n`)}`);
    const more = () => { if (!response.destroyed) response.write(line(`${'a'.repeat(40)} refs/heads/${'x'.repeat(900)}\n`), () => setTimeout(more, 1)); };
    more();
  },
};

test('when the time is over git ends, with every program that it had started', POSIX, async () => {
  for (const [what, act] of Object.entries(SERVERS)) {
    const { asked, port } = await serving(act);
    const { project } = await pointed(`http://127.0.0.1:${port}/x.git`);
    const reading = readerWith({}, { protocols: 'http', networkMs: 1500 }).read(project, TASKS);
    let most = 0;
    const looking = setInterval(() => { most = Math.max(most, running(`:${port}/`).length); }, 200);
    const { state } = await reading;
    clearInterval(looking);
    assert.ok(asked.length > 0 && most > 0, `${what}: git had asked it, with a program of its own`);
    assert.deepEqual([state, await leftWith(`:${port}/`), await readdir(COPIES)], ['not-fetched', [], []], what);
  }
  const { project } = await group(FILES);
  assert.equal((await readerWith().read(project, TASKS)).state, 'read');
  assert.deepEqual(await leftWith(root), [], 'nor is anything left after an answer');
});

/** Does its work as git would, after it started another program that says nothing, in the way that a helper can stay behind. */
const LEAVING = `const { spawn, spawnSync } = require('node:child_process');
const [mark, end, program, ...args] = process.argv.slice(1);
spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)', mark], { stdio: 'ignore' }).unref();
const more = () => process.stdout.write('x'.repeat(65536), more);
if (end === 'much') more(); else { const said = spawnSync(program, args); process.stdout.write(said.stdout); process.stderr.write(said.stderr); process.exitCode = said.status; }`;

test('a program that git leaves behind is ended too, after an answer and after too much of one', POSIX, async () => {
  const { project } = await group(FILES);
  for (const [end, state] of [['well', 'read'], ['much', 'not-fetched']]) {
    const mark = `left-behind-${process.pid}-${end}`;
    let seen = 0;
    const reader = readerWith({ run: async (program, args, options) => {
      if (!args.includes('ls-remote')) return run(program, args, options);
      const ended = await run(process.execPath, ['-e', LEAVING, mark, end, program, ...args], options);
      seen += 1;
      return ended;
    } });
    assert.deepEqual([(await reader.read(project, TASKS)).state, seen, await leftWith(mark)], [state, 1, []], end);
  }
});

test('a pipe in the place of a list of the project does not hold the reading', POSIX, async () => {
  const { project } = await group(FILES);
  const pipe = path.join(project, '.git', 'shallow');
  execFileSync('mkfifo', [pipe]);
  // Whoever waits for the pipe is let go at the end, also when this fails.
  const free = setTimeout(() => writeFile(pipe, '').catch(() => {}), 15_000);
  const found = await Promise.race([readerWith().read(project, TASKS), wait(12_000, { state: 'never' }, { ref: false })]);
  if (found.state !== 'never') clearTimeout(free);
  // git looks at that list by itself: what counts is that there is an answer, and that it is not a text of another place.
  assert.ok(['read', 'unreadable', 'not-fetched'].includes(found.state), found.state);
  assert.ok([null, GOOD].includes(found.text));
});

/** Puts the content of another object where git keeps the one with this id. */
async function swap(project, id, other) {
  const at = (one) => path.join(project, '.git', 'objects', one.slice(0, 2), one.slice(2));
  const bytes = await readFile(at(other));
  await rm(at(id), { force: true });
  await writeFile(at(id), bytes);
}

test('objects that were changed in the project are not taken for those of the remote', async () => {
  const { project } = await group(FILES);
  const folder = git(project, 'rev-parse', `origin/main:${path.dirname(inState(TASKS))}`);
  git(project, 'checkout', '-q', '-b', 'task');
  await commit(project, { [inState(TASKS)]: OTHERS });
  await swap(project, folder, git(project, 'rev-parse', `task:${path.dirname(inState(TASKS))}`));
  assert.equal(git(project, 'show', `origin/main:${inState(TASKS)}`), OTHERS.trim(), 'git alone gives the other one');
  const found = await readerWith().read(project, TASKS);
  assert.deepEqual([found.state, found.text], ['read', GOOD]);
});

test('a remote without its past gives its own rules, and never the older ones of the clone', async () => {
  const { theirs, remote, project } = await group(FILES);
  await commit(theirs, { [inState(TASKS)]: OTHERS }, 'two');
  git(theirs, 'push', '-q', 'origin', 'main');
  const mirror = place('mirror');
  git(root, 'clone', '-q', '--bare', '--depth=1', pathToFileURL(remote).href, mirror);
  git(project, 'config', 'remote.origin.url', mirror);
  const found = await readerWith().read(project, TASKS);
  assert.deepEqual([found.state, found.text, found.commit], ['read', OTHERS, git(theirs, 'rev-parse', 'HEAD')]);
});

test('the commit that is read is the one that the remote named, or nothing is', async () => {
  const { theirs, project } = await group(FILES);
  await commit(theirs, { [inState(TASKS)]: OTHERS }, 'two');
  const during = (act) => readerWith({ run: async (program, args, options) => (args.includes('fetch') ? act(program, args, options) : run(program, args, options)) }).read(project, TASKS);
  const states = [
    await during(async (...given) => { git(theirs, 'push', '-q', 'origin', 'main'); return run(...given); }),
    await during(async () => ({ code: 0, stdout: '', stderr: 'warning: rejected', reason: null })),
  ].map((found) => [found.state, found.text, taskRulesOf(found).wasRead]);
  assert.deepEqual(states, [['not-fetched', null, false], ['not-fetched', null, false]]);
});

/** A home whose settings are these, and which keeps in a file what its programs were asked. */
async function homeWith(settings) {
  const [home, log] = [place('home'), place('log')];
  const program = path.join(home, 'program.sh');
  await mkdir(home);
  await writeFile(program, `#!/bin/sh\necho "$@" >> '${log}'\necho x\n`);
  await chmod(program, 0o755);
  await writeFile(path.join(home, '.gitconfig'), `${await readFile(path.join(HOME, '.gitconfig'), 'utf8')}${settings(program)}`);
  const { env } = await described.describe({});
  return { log, machine: { home, env: { ...env, HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: home } } };
}

test('an address with a password in it is refused by name, and nobody is given or shown it', POSIX, async () => {
  const { asked, port } = await serving((request, response) => { response.writeHead(200, REFS); response.end('0000'); });
  const { log, machine } = await homeWith((program) => `[credential]\n\thelper = ${program}\n`);
  const token = `ghp_${'a1'.repeat(18)}`;
  const calls = [];
  const watching = readerWith({ ...machine, run: (program, args, options) => { calls.push([args, options.env]); return run(program, args, options); } }, { protocols: 'http:https:ssh' });
  for (const [address, secret] of [
    [`http://maria:not-hers@127.0.0.1:${port}/x.git`, 'not-hers'], [`http://maria:@127.0.0.1:${port}/maria.git`, 'maria'], [`http://:not-hers@127.0.0.1:${port}/x.git`, 'not-hers'],
    [`http://maria:not@hers@127.0.0.1:${port}/x.git`, 'hers'], [`ssh://maria:not-hers@127.0.0.1:${port}/x.git`, 'not-hers'], [`http://${token}@127.0.0.1:${port}/x.git`, token],
  ]) {
    const { project } = await pointed(address);
    const found = await watching.read(project, TASKS);
    assert.deepEqual([found.state, found.text], ['sign-in-in-address', null], address);
    const rules = taskRulesOf(found);
    assert.deepEqual([rules.state, rules.wasRead, rules.approvers], ['sign-in-in-address', false, []]);
    assert.doesNotMatch(JSON.stringify([found, rules, calls]), new RegExp(secret), address);
  }
  assert.deepEqual([asked, existsSync(log)], [[], false], 'neither the server nor the helper was asked');
  const { project } = await pointed(`http://maria@127.0.0.1:${port}/x.git`);
  assert.equal((await watching.read(project, TASKS)).state, 'not-fetched', 'a name alone is no secret, and the server is asked');
  assert.ok(asked.length > 0);
});

test('a server that wants a sign-in opens no window', POSIX, async () => {
  const { asked, port } = await serving((request, response) => { response.writeHead(401, { 'www-authenticate': 'Basic realm="x"' }); response.end(); });
  const { log, machine } = await homeWith((program) => `[core]\n\taskPass = ${program}\n`);
  const { project } = await pointed(`http://127.0.0.1:${port}/x.git`);
  assert.equal((await readerWith(machine, { protocols: 'http' }).read(project, TASKS)).state, 'not-fetched');
  assert.deepEqual([asked.length > 0, existsSync(log)], [true, false]);
});

test('an address of another kind is refused before git is given it', async () => {
  const calls = [];
  const watching = readerWith({ run: (program, args, options) => { calls.push(args); return run(program, args, options); } }, { protocols: undefined });
  for (const address of ['//host.invalid/share/x', '\\\\host.invalid\\share\\x', '/x.git', '../x.git', 'C:\\x.git', 'file:///x.git', 'http://host.invalid/x.git', 'git://host.invalid/x.git', 'ext::sh -c x', 'HTTPS://host.invalid/x.git', '']) {
    const { project } = await pointed(address);
    assert.equal((await watching.read(project, TASKS)).state, 'not-fetched', address);
  }
  assert.equal(calls.some((args) => args.includes('ls-remote') || args.includes('init')), false);
  const ended = { code: 128, stdout: '', stderr: '', reason: null };
  for (const address of ['https://host.invalid/x.git', 'ssh://git@host.invalid:22/x.git', 'git@host.invalid:example/x.git', 'work:example/x.git', '[::1]:x.git']) {
    const { project } = await pointed(address);
    const given = [];
    await readerWith({ run: (program, args, options) => (args.includes('ls-remote') ? (given.push(Object.values(options.env).includes(address)), ended) : run(program, args, options)) }, { protocols: undefined }).read(project, TASKS);
    assert.deepEqual(given, [true], address);
  }
});
