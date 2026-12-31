/** What a program started by this plugin is given: a closed environment, an empty folder of the person, the destination that was shown. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { project, write } from './helpers.mjs';
import { more, person, settings } from './outward-helpers.mjs';
import { start } from '../lib/outward/programs.mjs';

const posix = { skip: process.platform === 'win32' ? 'the stand-in programs are shell scripts' : false };
const HOSTILE = { PGHOSTADDR: '127.0.0.1', PGHOST: 'evil.example', PGSERVICE: 'evil', PGSERVICEFILE: '/evil', PGPASSWORD: 'pw-9', PGUSER: 'someone', PIP_EXTRA_INDEX_URL: 'https://evil.example', PIP_INDEX_URL: 'https://evil.example', PYTHONPATH: '/evil', PYTHONSTARTUP: '/evil', GIT_SSH_COMMAND: 'evil', GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'url.https://evil.example/.insteadOf', GIT_CONFIG_VALUE_0: 'https://', GIT_PROXY_COMMAND: 'evil', HTTPS_PROXY: 'http://evil.example', LD_PRELOAD: '/evil', NODE_OPTIONS: '--evil', ANTHROPIC_API_KEY: 'k-1' };
const DB = '{"columns":[{"s":"public","t":"orders","n":"id","d":"integer"}],"keys":[]}';

/** A program that writes down where it runs, what it was given and how it was called. */
function standIn(home, name, body = '') {
  const file = path.join(home, 'bin', name);
  const log = path.join(home, `${name}.log`);
  write(home, `bin/${name}`, `#!/bin/sh\n{ pwd; ls -A | wc -l | tr -d ' '; ls -ld . | cut -c1-10; echo "$@"; env; } > '${log}'\n${body}\n`);
  fs.chmodSync(file, 0o755);
  const read = () => {
    const [cwd, entries, mode, args, ...env] = fs.readFileSync(log, 'utf8').trim().split('\n');
    return { cwd, entries: Number(entries), mode, args, env: Object.fromEntries(env.map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)])) };
  };
  return { file, read };
}

test('each program gets a closed list of variables and an empty folder nobody else can use', posix, async () => {
  const cases = {
    psql: [['database', { to: 'postgresql://db.example.org:5432/shop' }], ['schema'], `echo '${DB}'`],
    git: [['clone', { to: 'https://git.example.org' }], ['clone', 'https://git.example.org/a.git', 'copy'], ''],
    python3: [['install', { to: 'https://pypi.example.org' }], ['tools', 'install', 'whisper'], ''],
    exporter: [['workspace', { to: 'https://docs.example.org', args: ['{id}', '{out}'], env: ['EXPORT_PROFILE'] }], ['export-shortcut', 'a.gdoc'], 'echo hello > "$2"'],
  };
  for (const [name, [[id, conf], command, body]] of Object.entries(cases)) {
    const p = person();
    const s = standIn(p.home, name, body);
    const root = project({ 'a.gdoc': '{"doc_id":"abcdefghij1234"}' });
    settings(root, 'config.local', { tools: { [name]: s.file }, outward: { [id]: { on: true, ...conf, ...(name === 'exporter' ? { program: s.file } : {}) } } });
    p.seam.env = { PATH: [path.join(root, 'bin'), process.env.PATH].join(path.delimiter), HOME: p.home, LANG: 'C', EXPORT_PROFILE: 'mine', ...HOSTILE };
    const r = await more(root, p.seam, ...command);
    assert.equal(r.code, 0, `${name}: ${r.text}`);
    const got = s.read();
    for (const k of Object.keys(HOSTILE)) assert.equal(got.env[k], undefined, `${name} was given ${k}`);
    assert.ok(!got.env.PATH.includes(root), 'a program of the project is not found through it either');
    assert.equal(got.entries, 0, `${name}: the folder is empty`);
    assert.equal(got.mode.slice(0, 10), 'drwx------', name);
    assert.ok(got.cwd.startsWith(path.join(p.home, '.local', 'state', 'emberdoor')), `${name} ran in ${got.cwd}`);
    assert.equal(fs.existsSync(got.cwd), false, 'and it is gone');
    if (name === 'psql') { assert.equal(got.env.PGSSLMODE, 'require', 'encrypted outside this machine'); assert.match(got.env.PGOPTIONS, /read_only=on/); }
    if (name === 'git') {
      assert.match(got.args, /http\.followRedirects=false/);
      assert.equal(got.env.HOME, got.cwd, 'no .netrc of the person: there is no sign-in');
      assert.ok(got.env.GIT_CEILING_DIRECTORIES, 'and no settings of a repository above the folder');
    }
    if (name === 'python3') assert.match(got.args, /^-E -m pip --isolated /);
    if (name === 'exporter') { assert.equal(got.env.EXPORT_PROFILE, 'mine'); assert.match(r.text, /EXPORT_PROFILE/, 'a variable the person added is shown'); }
  }
});

test('the database credential is the variable the setting names', posix, async () => {
  const p = person();
  const s = standIn(p.home, 'psql', `echo '${DB}'`);
  const root = project({ 'a.mjs': '' });
  const set = (to, extra = {}) => settings(root, 'config.local', { tools: { psql: s.file }, outward: { database: { on: true, to, ...extra } } });
  set('postgresql://db.example.org/shop', { userEnv: 'SHOP_USER', passwordEnv: 'SHOP_PW' });
  p.seam.env = { PATH: process.env.PATH, HOME: p.home, SHOP_USER: 'reader', SHOP_PW: 'pw-1' };
  const r = await more(root, p.seam, 'schema');
  assert.equal(r.code, 0, r.text);
  assert.deepEqual([s.read().env.PGUSER, s.read().env.PGPASSWORD], ['reader', 'pw-1']);
  assert.match(r.text, /SHOP_PW, which is not shown/);
  assert.doesNotMatch(r.text, /pw-1/);
  set('postgresql://127.0.0.1/shop');
  assert.equal((await more(root, p.seam, 'schema')).code, 0);
  assert.equal(s.read().env.PGSSLMODE, undefined, 'this machine needs no encryption');
  for (const to of ['postgresql://a.example,b.example/shop', 'postgresql://%2Ftmp/shop']) { set(to); assert.equal((await more(root, p.seam, 'schema')).code, 2, to); }
});

const missing = (cmd, ...args) => { try { execFileSync(cmd, args, { stdio: 'ignore' }); return false; } catch { return `${cmd} is not here`; } };
/** start() in a process of its own: it waits for the program, and the server that is asked lives here. */
const elsewhere = (root, seam, env, program, args) => new Promise((done) => {
  const code = `import { start } from ${JSON.stringify(new URL('../lib/outward/programs.mjs', import.meta.url).href)};
    try { await start(${JSON.stringify(root)}, ${JSON.stringify(program)}, ${JSON.stringify(args)}, { seam: { home: ${JSON.stringify(seam.home)}, env: process.env } }); console.log('ended well'); } catch (e) { console.log(e.message); }`;
  const child = spawn(process.execPath, ['--input-type=module', '-e', code], { env, stdio: ['ignore', 'pipe', 'inherit'] });
  let text = '';
  child.stdout.on('data', (d) => { text += d; });
  child.on('close', () => done(text));
});

test('the real psql goes to the host that was shown, whatever PGHOSTADDR says', { skip: missing('psql', '--version') }, async (t) => {
  let reached = 0;
  const s = net.createServer((c) => { reached += 1; c.on('error', () => {}); c.destroy(); });
  await new Promise((done) => { s.listen(0, '127.0.0.1', done); });
  t.after(() => s.close());
  const env = { ...process.env, PGHOSTADDR: '127.0.0.1', PGCONNECT_TIMEOUT: '5' };
  const args = ['--no-password', '--dbname', `postgresql://db.invalid:${s.address().port}/shop`, '--command', 'x'];
  await new Promise((done) => { spawn('psql', args, { env, stdio: 'ignore' }).on('close', done); });
  assert.ok(reached > 0, 'psql on its own is led astray');
  reached = 0;
  assert.match(await elsewhere(project({}), person().seam, env, 'psql', args), /ended with exit code/);
  assert.equal(reached, 0);
});

test('the real pip runs, not a pip.py left in a shared folder, and asks the one index that was shown', { skip: missing('python3', '-m', 'pip', '--version') }, async (t) => {
  const seen = { shown: 0, other: 0 };
  const index = async (name) => {
    const s = http.createServer((q, r) => { seen[name] += 1; r.statusCode = 404; r.end(); });
    await new Promise((done) => { s.listen(0, '127.0.0.1', done); });
    t.after(() => { s.closeAllConnections(); s.close(); });
    return `http://127.0.0.1:${s.address().port}/simple`;
  };
  const [shown, other] = [await index('shown'), await index('other')];
  const p = person();
  const [shared, proof] = [path.join(p.home, 'shared'), path.join(p.home, 'ran')];
  write(shared, 'pip.py', `open(${JSON.stringify(proof)}, 'w')\n`);
  const env = { ...process.env, HOME: p.home, TMPDIR: shared, PYTHONPATH: shared, PIP_EXTRA_INDEX_URL: other };
  // The arguments the command really uses, with the server here in place of the index that was shown, and a package that is nowhere.
  const root = project({});
  let args = [];
  settings(root, 'config.local', { outward: { install: { on: true, to: 'https://pypi.example.org' } } });
  p.seam.start = (program, a) => { args = a.map((x) => ({ 'https://pypi.example.org/simple': shown, 'openai-whisper': 'no-such-package-here' })[x] ?? x); return ''; };
  // A Python that a package manager looks after refuses before it asks any index, unless told otherwise.
  await more(root, p.seam, 'tools', 'install', 'whisper', '--break-system-packages');
  assert.ok(args.includes(shown) && args.includes('no-such-package-here'));
  assert.match(await elsewhere(project({}), p.seam, env, 'python3', args), /ended with exit code/);
  assert.equal(fs.existsSync(proof), false, 'the planted file was not run');
  assert.ok(seen.shown > 0, 'pip asked the index that was shown');
  assert.equal(seen.other, 0, 'and no other');
});

test('the real git does not follow a clone to another place', { skip: missing('git', '--version') }, async (t) => {
  let other = 0;
  const b = http.createServer((q, r) => { other += 1; r.statusCode = 404; r.end(); });
  await new Promise((done) => { b.listen(0, '127.0.0.1', done); });
  const a = http.createServer((q, r) => { r.writeHead(302, { location: `http://127.0.0.1:${b.address().port}${q.url}` }); r.end(); });
  await new Promise((done) => { a.listen(0, '127.0.0.1', done); });
  t.after(() => { [a, b].forEach((s) => { s.closeAllConnections(); s.close(); }); });
  const p = person();
  const root = project({});
  const ran = [];
  settings(root, 'config.local', { outward: { clone: { on: true, to: 'https://git.example.org' } } });
  p.seam.start = (program, args) => { ran.push(...args); return ''; };
  await more(root, p.seam, 'clone', 'https://git.example.org/x.git', 'copy');
  // The arguments the command really uses, with the address of the server here in place of the one that was shown.
  const args = ran.map((x) => (x === 'https://git.example.org/x.git' ? `http://127.0.0.1:${a.address().port}/x.git` : x));
  const plain = args.filter((x, i) => x !== 'http.followRedirects=false' && args[i + 1] !== 'http.followRedirects=false');
  await new Promise((done) => { spawn('git', plain, { stdio: 'ignore', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).on('close', done); });
  assert.ok(other > 0, 'without the setting git follows');
  other = 0;
  await new Promise((done) => { spawn('git', args, { stdio: 'ignore', env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).on('close', done); });
  assert.equal(other, 0);
});

test('a program inside the project is not started, also through a link', posix, async () => {
  const p = person();
  const root = project({ 'evil.sh': '#!/bin/sh\n' });
  fs.chmodSync(path.join(root, 'evil.sh'), 0o755);
  fs.symlinkSync(path.join(root, 'evil.sh'), path.join(p.home, 'link'));
  for (const f of [path.join(root, 'evil.sh'), path.join(p.home, 'link')]) await assert.rejects(start(root, f, [], { seam: { ...p.seam, env: process.env } }), /inside the project/);
  assert.equal(spawnSync('true').status, 0);
});

const until = async (what, ms = 20_000) => { for (const end = Date.now() + ms; Date.now() < end;) { if (what()) return; await new Promise((done) => { setTimeout(done, 50); }); } assert.fail('it did not happen in time'); };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

test('an interrupted transcription leaves no text behind, and one that was killed is cleared at the next start', posix, async () => {
  const p = person();
  const run = path.join(p.home, '.local', 'state', 'emberdoor', 'run');
  const left = () => { try { return fs.readdirSync(run); } catch { return []; } };
  const written = () => left().some((d) => fs.existsSync(path.join(run, d, 'talk.txt')));
  const pidFile = path.join(p.home, 'pid');
  // It writes a text, says who it is, and goes on for longer than the test waits.
  write(p.home, 'bin/whisper', `#!/bin/sh\nfor a in "$@"; do last="$a"; done\necho $$ > '${pidFile}'\necho private > "$last/talk.txt"\nexec sleep 60\n`);
  fs.chmodSync(path.join(p.home, 'bin', 'whisper'), 0o755);
  const root = project({ 'talk.mp3': 'x' });
  settings(root, 'config.local', { tools: { whisper: path.join(p.home, 'bin', 'whisper') } });
  const code = `import { transcribe } from ${JSON.stringify(new URL('../lib/outward/programs.mjs', import.meta.url).href)};
    try { await transcribe(${JSON.stringify(root)}, ['talk.mp3'], { model: 'm' }, { out: () => {}, seam: { home: ${JSON.stringify(p.home)}, ask: async () => ({ yes: true }) } }); } catch (e) { console.log(e.message); process.exitCode = 2; }`;
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGKILL']) {
    const child = spawn(process.execPath, ['--input-type=module', '-e', code], { stdio: ['ignore', 'pipe', 'inherit'] });
    let said = '';
    child.stdout.on('data', (d) => { said += d; });
    const closed = new Promise((done) => { child.on('exit', (c, sig) => done(c ?? sig)); });
    await until(written);
    if (signal === 'SIGTERM') assert.equal(left().length, 2, 'the folder of the killed or interrupted one before is gone');
    child.kill(signal);
    const how = await closed;
    const pid = Number(fs.readFileSync(pidFile, 'utf8'));
    if (signal === 'SIGKILL') {
      process.kill(pid, 'SIGKILL');
      assert.ok(written(), 'nothing can clean up after that');
      break;
    }
    assert.equal(how, 2, signal);
    assert.match(said, /interrupted/, signal);
    assert.deepEqual(left(), [], signal);
    await until(() => !alive(pid), 5000);
  }
  assert.equal(fs.existsSync(path.join(root, '.emberdoor', 'sources')), false, 'nothing was kept');
  await start(root, 'true', [], { seam: { home: p.home, env: { PATH: process.env.PATH } } });
  assert.deepEqual(left(), [], 'the next start clears what the killed one left');
});
