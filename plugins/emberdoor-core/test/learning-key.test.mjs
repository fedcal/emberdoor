// The key that tells the sessions this computer saw (lib/corrections-key.mjs): where it is, who makes it, and what
// is said when it cannot be used. Every test has its own project and its own Claude Code folder.
import './fixtures/own-home.mjs';
import { test, describe, beforeEach, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { ensureDirs, listFacts, paths } from '../lib/emberdoor.mjs';
import { correctionKey, listCandidates, pendingCount, recordCorrections, removeCandidates } from '../lib/corrections.mjs';
import { keyStatus, makeKey } from '../lib/corrections-key.mjs';
import { promoteRepeated } from '../lib/learning.mjs';

const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const RULE = 'Always use pnpm.';
const OTHER = 'Never use yarn.';

let box; let root; let claude; let env;
const learning = (correctionSessions) => fs.writeFileSync(paths(root).config, JSON.stringify({ learning: { correctionSessions } }));
const folder = () => path.join(claude, 'emberdoor');
const keyFile = () => path.join(folder(), 'corrections.key');
const store = () => path.join(paths(root).scratch, 'corrections', 'candidates.jsonl');
const stored = () => fs.readFileSync(store(), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const say = (sentence, session) => recordCorrections(root, [sentence], new Date('2026-12-01T10:00:00Z'), session);
const counts = () => listCandidates(root).map((c) => c.sessions.length);
const putKey = (bytes = crypto.randomBytes(32)) => { fs.mkdirSync(folder(), { recursive: true }); fs.writeFileSync(keyFile(), bytes, { mode: 0o600 }); return bytes; };
/** The line of an earlier version: the mark is a fixed form that must stay readable. */
const earlierLine = (key, sentence, ids) => `${JSON.stringify({ at: '2026-12-01T10:00:00.000Z', sentence, sessions: ids.map((id) => ({
  id, at: '2026-12-01T10:00:00.000Z', mark: crypto.createHmac('sha256', key).update([fs.realpathSync.native(root), correctionKey(sentence), id].join('\0')).digest('hex'),
})) })}\n`;
const putStore = (text) => { fs.mkdirSync(path.dirname(store()), { recursive: true }); fs.writeFileSync(store(), text); };
const start = (script, args, input) => spawnSync(process.execPath, [path.join(PLUGIN, ...script), ...args], { cwd: root, input, encoding: 'utf8', env: { ...process.env, HOME: box, USERPROFILE: box, EMBERDOOR_PROJECT_DIR: root } });
const hook = (prompt, session_id) => {
  const r = start(['hooks', 'prompt-context.mjs'], [], JSON.stringify({ cwd: root, prompt, session_id }));
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim() ? JSON.parse(r.stdout) : null;
};
const cli = (...args) => start(['bin', 'emberdoor.mjs'], args).stdout;
const everyFile = (dir) => fs.readdirSync(dir, { recursive: true }).map(String).sort();
/** Something no program can read as a key, on every system. */
const breakKey = () => { fs.rmSync(keyFile(), { force: true }); fs.mkdirSync(keyFile(), { recursive: true }); };

beforeEach(() => {
  box = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-key-'));
  root = path.join(box, 'project'); claude = path.join(box, 'claude');
  fs.mkdirSync(root); fs.mkdirSync(claude); ensureDirs(root); learning(3);
  env = process.env.CLAUDE_CONFIG_DIR; process.env.CLAUDE_CONFIG_DIR = claude;
});
afterEach(() => {
  mock.restoreAll();
  if (env === undefined) delete process.env.CLAUDE_CONFIG_DIR; else process.env.CLAUDE_CONFIG_DIR = env;
  fs.rmSync(box, { recursive: true, force: true });
});

describe('a key that is there keeps working', () => {
  test('the sessions an earlier version counted still count, and the third makes the rule', () => {
    putStore(earlierLine(putKey(), RULE, ['a', 'b']));
    const before = fs.readFileSync(keyFile());
    assert.deepEqual(counts(), [2]);
    say(RULE, 'c');
    assert.equal(promoteRepeated(root, 3).length, 1);
    assert.deepEqual(fs.readFileSync(keyFile()), before);
  });
  test('with the learning off, it goes on counting', () => {
    putStore(earlierLine(putKey(), RULE, ['a'])); learning(0);
    say(RULE, 'b');
    assert.deepEqual(counts(), [2]);
  });
  test('behind a link of the person too', (t) => {
    const key = putKey(); const real = path.join(box, 'real.key');
    fs.renameSync(keyFile(), real);
    try { fs.symlinkSync(real, keyFile()); } catch { return t.skip('no links here'); }
    putStore(earlierLine(key, RULE, ['a', 'b']));
    assert.deepEqual(counts(), [2]);
  });
});

describe('the key stays out of git, and out of the project', () => {
  test('a .gitignore is written beside it, and git offers nothing of that folder', (t) => {
    say(RULE, 'a');
    assert.equal(fs.readFileSync(keyFile()).length, 32);
    assert.equal(fs.readFileSync(path.join(folder(), '.gitignore'), 'utf8'), '*\n');
    if (process.platform !== 'win32') assert.equal(fs.statSync(keyFile()).mode & 0o777, 0o600);
    assert.deepEqual(everyFile(folder()), ['.gitignore', 'corrections.key'], 'nothing else is left');
    const git = (...a) => spawnSync('git', ['-C', claude, ...a], { encoding: 'utf8' });
    if (git('init', '-q').status !== 0) return t.skip('no git here');
    assert.equal(git('status', '--porcelain', '--untracked-files=all').stdout, '');
  });
  test('beside a key that is already there as well, at the next correction, also with the learning off', () => {
    putKey(); learning(0);
    assert.match(cli('doctor'), /note\s+[^\n]*corrections\.key[^\n]*\.gitignore/);
    say(RULE, 'a');
    assert.equal(fs.readFileSync(path.join(folder(), '.gitignore'), 'utf8'), '*\n');
    assert.doesNotMatch(cli('doctor'), /corrections\.key/);
  });
  for (const [what, prepare] of Object.entries({ 'a key': () => putKey(), 'no key yet': () => fs.mkdirSync(folder()), 'a key cut short': () => putKey(crypto.randomBytes(5)) })) {
    test(`a .gitignore of the person is left as it is, beside ${what}`, () => {
      prepare(); fs.writeFileSync(path.join(folder(), '.gitignore'), 'mine\n');
      say(RULE, 'a');
      assert.equal(fs.readFileSync(path.join(folder(), '.gitignore'), 'utf8'), 'mine\n');
      assert.equal(fs.readFileSync(keyFile()).length, 32);
    });
  }
  test('the .gitignore comes first: when it cannot be written, no key is made, and that is told', () => {
    const write = fs.writeFileSync;
    mock.method(fs, 'writeFileSync', (file, ...rest) => {
      if (String(file).endsWith('.gitignore')) throw Object.assign(new Error('no'), { code: 'EACCES' });
      return write(file, ...rest);
    });
    const made = makeKey({ create: true });
    assert.equal(made.status, 'could-not-measure'); assert.equal(made.key, null); assert.match(made.reason, /EACCES/);
    assert.deepEqual(everyFile(folder()), []);
  });

  const git = (...a) => spawnSync('git', ['-C', claude, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { encoding: 'utf8' });
  const commitKey = () => { putKey(); git('init', '-q'); git('add', '-f', 'emberdoor/corrections.key'); return git('commit', '-qm', 'one').status === 0; };
  test('a key that git already tracks is named, with a .gitignore beside it too, and the advice works', (t) => {
    if (!commitKey()) return t.skip('no git here');
    const told = /note\s+[^\n]*git tracks[^\n]*corrections\.key[^\n]*\n[^\n]*rm --cached/;
    say(RULE, 'a');
    assert.ok(fs.existsSync(path.join(folder(), '.gitignore')));
    assert.match(cli('doctor'), told);
    learning(0); assert.match(cli('doctor'), told, 'with the learning off too');
    learning(3); fs.rmSync(keyFile()); assert.match(cli('doctor'), told, 'and when only the key was deleted: git would take the new one');
    say(RULE, 'b');
    assert.match(git('status', '--porcelain').stdout, /corrections\.key/);
    git('rm', '-q', '--cached', 'emberdoor/corrections.key'); git('commit', '-qm', 'two'); fs.rmSync(keyFile());
    say(RULE, 'c');
    assert.equal(git('status', '--porcelain', '--untracked-files=all').stdout, '');
    assert.doesNotMatch(cli('doctor'), /git tracks/);
  });
  test('the same when the Claude Code folder is a link into the repository, or the key is', (t) => {
    if (!commitKey()) return t.skip('no git here');
    const other = path.join(box, 'other', 'emberdoor');
    try {
      fs.symlinkSync(claude, path.join(box, 'linked'), 'junction');
      fs.mkdirSync(other, { recursive: true }); fs.symlinkSync(keyFile(), path.join(other, 'corrections.key'));
    } catch { return t.skip('no links here'); }
    for (const at of ['linked', 'other']) {
      process.env.CLAUDE_CONFIG_DIR = path.join(box, at);
      assert.match(cli('doctor'), /note\s+[^\n]*git tracks/, at);
    }
  });
  test('when git cannot say, doctor says that, and not that all is well', () => {
    putKey(); fs.writeFileSync(path.join(claude, '.git'), 'gitdir: nowhere\n');
    assert.match(cli('doctor'), /CNM\s+[^\n]*could-not-measure[^\n]*git[^\n]*corrections\.key/);
  });
  test('a relative CLAUDE_CONFIG_DIR is not followed: neither written nor read in the project, and doctor says so', () => {
    process.env.CLAUDE_CONFIG_DIR = 'conf';
    const brought = path.join(root, 'conf', 'emberdoor', 'corrections.key');
    const key = crypto.randomBytes(32);
    fs.mkdirSync(path.dirname(brought), { recursive: true }); fs.writeFileSync(brought, key);
    putStore(earlierLine(key, RULE, ['a', 'b', 'c']));
    assert.equal(hook(RULE, 'd')?.systemMessage, undefined);
    assert.equal(listFacts(root).length, 0, 'a key that the project brings makes no session count');
    assert.deepEqual(everyFile(path.join(root, 'conf')), ['emberdoor', path.join('emberdoor', 'corrections.key')]);
    assert.equal(fs.readFileSync(path.join(box, '.claude', 'emberdoor', 'corrections.key')).length, 32);
    assert.match(cli('doctor'), /note\s+[^\n]*CLAUDE_CONFIG_DIR[^\n]*relative/);
  });
});

describe('the key itself', () => {
  const keyIn = (name) => { process.env.CLAUDE_CONFIG_DIR = path.join(box, name); return makeKey({ create: true }).key; };
  const apart = (one, two) => { assert.equal(one.length, 32); assert.notDeepEqual(one, two); assert.ok(new Set(one).size > 8); };
  test('is another one in every folder', () => apart(keyIn('one'), keyIn('two')));
  test('on a disk without hard links as well', () => {
    mock.method(fs, 'linkSync', () => { throw Object.assign(new Error('no'), { code: 'EPERM' }); });
    apart(keyIn('one'), keyIn('two'));
    assert.deepEqual(everyFile(path.join(box, 'one', 'emberdoor')), ['.gitignore', 'corrections.key']);
  });
  test('of a session that was faster is kept', () => {
    const write = fs.writeFileSync; const other = crypto.randomBytes(32);
    mock.method(fs, 'writeFileSync', (file, ...rest) => { write(file, ...rest); if (String(file).endsWith('.tmp')) write(keyFile(), other); });
    assert.deepEqual(makeKey({ create: true }).key, other);
    assert.deepEqual(fs.readFileSync(keyFile()), other);
  });
  test('is not made without a home folder that has a full path', () => {
    const { CLAUDE_CONFIG_DIR, ...rest } = process.env;
    const r = spawnSync(process.execPath, [path.join(PLUGIN, 'hooks', 'prompt-context.mjs')], { cwd: root, encoding: 'utf8', input: JSON.stringify({ cwd: root, prompt: RULE, session_id: 'a' }), env: { ...rest, HOME: 'home', USERPROFILE: 'home', EMBERDOOR_PROJECT_DIR: root } });
    assert.match(JSON.parse(r.stdout).systemMessage, /no home folder/);
    assert.equal(fs.existsSync(path.join(root, 'home')), false);
  });
});

test('a session counts once, whatever form its id is written in: only text is an id', () => {
  say(RULE, 'a');
  const [line] = stored(); const [seen] = line.sessions;
  putStore(`${JSON.stringify({ ...line, sessions: [seen, { ...seen, id: ['a'] }, { ...seen, id: [['a']] }] })}\n`);
  assert.deepEqual(counts(), [1]);
  recordCorrections(root, [RULE], new Date('2026-12-02T10:00:00Z'), ['b']);
  assert.deepEqual(counts(), [1]);
  assert.deepEqual(stored()[0].sessions.filter((s) => typeof s.id !== 'string' && s.id[0] === 'b'), []);
});

describe('a key that cannot be used is told, and costs no count', () => {
  test('a pipe in its place is refused, and nothing waits on it', (t) => {
    fs.mkdirSync(folder());
    if (process.platform === 'win32' || spawnSync('mkfifo', [keyFile()]).status !== 0) return t.skip('no pipes here');
    const code = `import { makeKey } from ${JSON.stringify(new URL('../lib/corrections-key.mjs', import.meta.url).href)}; console.log(makeKey({ create: true }).reason)`;
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', timeout: 10_000 });
    assert.match(r.stdout, /not a regular file/);
  });
  test('a key that cannot be read is never replaced', () => {
    const real = putKey(); const read = fs.readFileSync;
    mock.method(fs, 'readFileSync', (file, ...rest) => { if (String(file) === keyFile()) throw Object.assign(new Error('no'), { code: 'EACCES' }); return read(file, ...rest); });
    assert.equal(makeKey({ create: true }).status, 'could-not-measure');
    mock.restoreAll();
    assert.deepEqual(keyStatus().key, real);
  });
  test('unreadable: the stored sessions stay on the disk, and count again once it is back', () => {
    say(RULE, 'a'); say(RULE, 'b');
    const key = fs.readFileSync(keyFile());
    const line = stored()[0];
    breakKey();
    say(OTHER, 'c'); say(RULE, 'c');
    assert.deepEqual(stored()[0], line);
    assert.deepEqual(counts(), [0, 0], 'nothing counts while it cannot be read');
    removeCandidates(root, [correctionKey(OTHER)]);
    assert.deepEqual(stored(), [line]);
    fs.rmdirSync(keyFile()); putKey(key);
    assert.deepEqual(counts(), [2]);
  });
  test('unreadable by permission: the same, and the key is left alone', (t) => {
    if (process.platform === 'win32' || process.getuid?.() === 0) return t.skip('permissions do not stop this user');
    say(RULE, 'a'); say(RULE, 'b');
    fs.chmodSync(keyFile(), 0);
    say(OTHER, 'c');
    assert.equal(stored()[0].sessions.length, 2);
    assert.match(cli('doctor'), /CNM\s+[^\n]*could-not-measure[^\n]*EACCES/);
    fs.chmodSync(keyFile(), 0o600);
    assert.deepEqual(counts(), [2, 0]);
  });
  for (const [what, spoil] of Object.entries({ 'a folder in its place': breakKey, 'a link that leads nowhere': () => { fs.rmSync(keyFile()); fs.symlinkSync(path.join(box, 'nowhere'), keyFile()); } })) {
    test(`${what}: doctor, the hook and the list of candidates say so`, (t) => {
      say(RULE, 'a');
      try { spoil(); } catch { return t.skip('no links here'); }
      assert.match(cli('doctor'), /CNM\s+[^\n]*could-not-measure[^\n]*corrections\.key/);
      assert.match(keyStatus().reason, /not a regular file|leads nowhere/);
      assert.match(hook(RULE, 'b').systemMessage, /corrections\.key/);
      assert.equal(hook("That's not what I asked for.", 'b'), null, 'a sentence that never counts loses nothing');
      const list = cli('memory', 'candidates');
      assert.match(list, /could-not-measure[^\n]*corrections\.key/);
      assert.doesNotMatch(list, /said in 0 of 3/);
      assert.equal(fs.existsSync(path.join(box, 'nowhere')), false);
    });
  }
  test('a folder where no key can be made: the same', () => {
    fs.writeFileSync(folder(), 'a file, not a folder');
    assert.match(cli('doctor'), /CNM\s+[^\n]*could-not-measure[^\n]*corrections\.key/);
    assert.match(hook(RULE, 'a').systemMessage, /corrections\.key/);
    assert.equal(listCandidates(root).length, 1, 'the words are kept');
  });
  for (const size of [0, 31]) test(`cut short at ${size} bytes: told, then replaced at the next correction`, () => {
    putKey(crypto.randomBytes(size));
    assert.match(cli('doctor'), /CNM\s+[^\n]*could-not-measure[^\n]*too short/);
    assert.equal(fs.readFileSync(keyFile()).length, size, 'reading replaces nothing');
    for (const id of ['a', 'b']) assert.equal(hook(RULE, id)?.systemMessage, undefined);
    assert.equal(fs.readFileSync(keyFile()).length, 32);
    assert.deepEqual(counts(), [2]);
    assert.deepEqual(everyFile(folder()), ['.gitignore', 'corrections.key']);
    assert.doesNotMatch(cli('doctor'), /CNM[^\n]*corrections\.key/);
  });
  test('with the learning off nothing depends on it, and nothing is said', () => {
    putKey(crypto.randomBytes(3)); fs.writeFileSync(path.join(folder(), '.gitignore'), '*\n'); learning(0);
    assert.doesNotMatch(cli('doctor'), /corrections\.key/);
    assert.equal(hook(RULE, 'a'), null);
    assert.equal(fs.readFileSync(keyFile()).length, 3);
  });
});

describe('only a correction makes the key, and only with the learning on', () => {
  test('reading makes nothing: the list, the count, the rules, a session start, doctor', () => {
    putStore(earlierLine(crypto.randomBytes(32), RULE, ['a', 'b', 'c']));
    const line = fs.readFileSync(store(), 'utf8');
    assert.deepEqual(counts(), [0]); assert.equal(pendingCount(root), 1); assert.deepEqual(promoteRepeated(root, 3), []);
    start(['hooks', 'session-start.mjs'], [], JSON.stringify({ cwd: root, start_reason: 'startup' }));
    start(['hooks', 'precompact-persist.mjs'], [], JSON.stringify({ cwd: root, trigger: 'auto' }));
    cli('memory', 'candidates');
    assert.match(cli('doctor'), /ok\s+[^\n]*first correction/);
    assert.deepEqual(everyFile(claude), []);
    assert.equal(fs.readFileSync(store(), 'utf8'), line);
  });
  test('the learning off, a correction is kept and makes no key', () => {
    learning(0);
    assert.equal(hook(RULE, 'a'), null);
    assert.equal(listCandidates(root).length, 1);
    assert.deepEqual(everyFile(claude), []);
  });
  test('no words, or no usable session: no key', () => {
    recordCorrections(root, [], new Date(), 'a'); say(RULE, '../x'); say(OTHER, null);
    assert.deepEqual(everyFile(claude), []);
    assert.equal(pendingCount(root), 2);
  });
  test('turned on later, the words said before are there and the count starts', () => {
    learning(0); hook(RULE, 'a'); learning(3);
    hook(RULE, 'b');
    assert.deepEqual(counts(), [1]);
  });
  test('two corrections at once leave one key, and both sessions count', async () => {
    const { spawn } = await import('node:child_process');
    const one = (n) => new Promise((done) => {
      const other = path.join(box, `project-${n}`); fs.mkdirSync(other); ensureDirs(other);
      fs.writeFileSync(paths(other).config, JSON.stringify({ learning: { correctionSessions: 3 } }));
      const p = spawn(process.execPath, [path.join(PLUGIN, 'hooks', 'prompt-context.mjs')], { cwd: other, env: { ...process.env, HOME: box, USERPROFILE: box, EMBERDOOR_PROJECT_DIR: other }, stdio: ['pipe', 'ignore', 'ignore'] });
      p.on('close', () => done(listCandidates(other)[0].sessions.length));
      p.stdin.end(JSON.stringify({ cwd: other, prompt: RULE, session_id: 'a' }));
    });
    assert.deepEqual(await Promise.all([1, 2, 3, 4, 5, 6].map(one)), [1, 1, 1, 1, 1, 1]);
    assert.deepEqual(everyFile(folder()), ['.gitignore', 'corrections.key']);
  });
});
