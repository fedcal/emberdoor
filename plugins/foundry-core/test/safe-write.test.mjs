/**
 * lib/safe-write.mjs, the one way Foundry writes under a project's folder, and the lookup of the
 * programs it starts (scripts/win-spawn.mjs). What hooks and commands do with them is tested in
 * project-links.test.mjs. Links point only at files this test created.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { safeWrite, safeAppend, safeMkdir, checkWritable, refusedWrites, REFUSED } from '../lib/safe-write.mjs';
import { findProgram, programsOnPath, planCommand } from '../scripts/win-spawn.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const POSIX = process.platform !== 'win32';
const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });

function tempDir() {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-safe-write-')));
  made.push(dir);
  return dir;
}
function link(to, at, type = 'dir') {
  try { fs.symlinkSync(to, at, POSIX ? type : type === 'dir' ? 'junction' : 'file'); return true; } catch (err) {
    if (['EPERM', 'EACCES', 'ENOSYS'].includes(err.code)) return false;
    throw err;
  }
}
const refused = (why) => (err) => err.code === REFUSED && why.test(err.message);
const writers = { safeWrite, safeAppend, checkWritable, exclusive: (r, f, d) => safeWrite(r, f, d, { exclusive: true }) };

describe('safe-write', () => {
  test('the copies in the other plugins are the same file', () => {
    const own = fs.readFileSync(path.join(CORE, 'lib', 'safe-write.mjs'), 'utf8');
    for (const plugin of ['foundry-business', 'foundry-growth']) {
      assert.equal(fs.readFileSync(path.join(CORE, '..', plugin, 'hooks', 'safe-write.mjs'), 'utf8'), own, plugin);
    }
  });

  for (const [name, write] of Object.entries(writers)) {
    test(`${name} refuses a link as the file, wherever it leads, and names it`, (t) => {
      const root = tempDir();
      const other = tempDir();
      fs.writeFileSync(path.join(other, 'theirs'), 'x');
      fs.writeFileSync(path.join(root, 'ours'), 'x');
      if (!link(path.join(other, 'theirs'), path.join(root, 'out'), 'file')) return t.skip('no links here');
      link(path.join(root, 'ours'), path.join(root, 'in'), 'file');
      link(path.join(other, 'missing'), path.join(root, 'nowhere'), 'file');
      for (const f of ['out', 'in', 'nowhere']) assert.throws(() => write(root, path.join(root, f), 'new'), refused(new RegExp(`^${f} is a link`)));
      assert.equal(fs.readFileSync(path.join(other, 'theirs'), 'utf8'), 'x');
      assert.equal(fs.readFileSync(path.join(root, 'ours'), 'utf8'), 'x');
      assert.deepEqual(fs.readdirSync(other), ['theirs']);
      assert.deepEqual(fs.readdirSync(root).sort(), ['in', 'nowhere', 'ours', 'out'], 'no temporary file is left');
    });

    test(`${name} refuses a folder link that leads outside or nowhere, at any depth`, (t) => {
      const root = tempDir();
      const other = tempDir();
      fs.mkdirSync(path.join(root, 'a'));
      if (!link(other, path.join(root, 'a', 'b'))) return t.skip('no links here');
      link(path.join(other, 'gone'), path.join(root, 'c'));
      assert.throws(() => write(root, path.join(root, 'a', 'b', 'd', 'f'), 'new'), refused(/^a\/b is a link that leads outside the project/));
      assert.throws(() => write(root, path.join(root, 'c', 'f'), 'new'), refused(/^c is a link that leads nowhere/));
      assert.throws(() => write(root, path.join(root, '..', 'f'), 'new'), refused(/outside the project/));
      assert.deepEqual(fs.readdirSync(other), []);
    });
  }

  test('a link to a link that leaves the project is refused; a sibling with a longer name is outside', (t) => {
    const parent = tempDir();
    const root = path.join(parent, 'app');
    fs.mkdirSync(root);
    fs.mkdirSync(path.join(parent, 'app-data'));
    if (!link(path.join(parent, 'app-data'), path.join(root, 'two'))) return t.skip('no links here');
    link(path.join(root, 'two'), path.join(root, 'one'));
    for (const d of ['one', 'two']) assert.throws(() => safeWrite(root, path.join(root, d, 'f'), 'x'), refused(/outside the project/));
    assert.deepEqual(fs.readdirSync(path.join(parent, 'app-data')), []);
  });

  test('a folder linked inside the project, and a root that is itself behind a link, are written', (t) => {
    const parent = tempDir();
    const root = path.join(parent, 'real');
    fs.mkdirSync(path.join(root, 'x'), { recursive: true });
    if (!link(root, path.join(parent, 'alias'))) return t.skip('no links here');
    link(path.join(root, 'x'), path.join(root, 'y'));
    const alias = path.join(parent, 'alias');
    safeWrite(alias, path.join(alias, 'y', 'deep', 'f'), 'one');
    safeAppend(alias, path.join(alias, 'y', 'deep', 'f'), ' two');
    assert.equal(fs.readFileSync(path.join(root, 'x', 'deep', 'f'), 'utf8'), 'one two');
  });

  test('replacing keeps the permissions, leaves no temporary file, and respects read-only', { skip: !POSIX || process.getuid?.() === 0 }, () => {
    const root = tempDir();
    const f = path.join(root, 'f');
    fs.writeFileSync(f, 'old', { mode: 0o600 });
    safeWrite(root, f, 'new');
    assert.equal(fs.statSync(f).mode & 0o777, 0o600);
    assert.deepEqual(fs.readdirSync(root), ['f']);
    fs.chmodSync(f, 0o400);
    assert.throws(() => safeWrite(root, f, 'again'), { code: 'EACCES' });
    assert.equal(fs.readFileSync(f, 'utf8'), 'new');
  });

  test('a pipe and a folder are refused at once, not waited on', { skip: !POSIX }, () => {
    const root = tempDir();
    assert.equal(spawnSync('mkfifo', [path.join(root, 'pipe')]).status, 0);
    fs.mkdirSync(path.join(root, 'folder'));
    for (const f of ['pipe', 'folder']) {
      for (const write of Object.values(writers)) assert.throws(() => write(root, path.join(root, f), 'x'), refused(/is not a regular file/));
    }
  });

  test('exclusive creates, and never replaces', () => {
    const root = tempDir();
    safeWrite(root, path.join(root, 'n', 'f'), 'one', { exclusive: true });
    assert.throws(() => safeWrite(root, path.join(root, 'n', 'f'), 'two', { exclusive: true }), { code: 'EEXIST' });
    assert.equal(fs.readFileSync(path.join(root, 'n', 'f'), 'utf8'), 'one');
  });

  test('a log above its size is moved aside once and started again', () => {
    const root = tempDir();
    const log = path.join(root, 'log');
    for (const line of ['aaaa\n', 'bbbb\n', 'cccc\n']) safeAppend(root, log, line, { maxBytes: 8, rolled: 'log.1' });
    assert.equal(fs.readFileSync(path.join(root, 'log.1'), 'utf8'), 'aaaa\nbbbb\n');
    assert.equal(fs.readFileSync(log, 'utf8'), 'cccc\n');
  });

  test('looking changes nothing, and names each link once', (t) => {
    const root = tempDir();
    if (!link(tempDir(), path.join(root, 'a'))) return t.skip('no links here');
    assert.equal(refusedWrites(root, [path.join(root, 'a', '1'), path.join(root, 'a', '2'), path.join(root, 'b', 'c')]).length, 1);
    assert.deepEqual(fs.readdirSync(root), ['a']);
    assert.deepEqual(refusedWrites(path.join(root, 'absent'), [path.join(root, 'absent', 'f')]), []);
    assert.throws(() => safeMkdir(root, path.join(root, 'a', 'b')), refused(/^a is a link/));
  });
});

describe('the lookup of a program', () => {
  const at = (...files) => ({ exists: (f) => files.includes(f) });
  const win = { platform: 'win32', cwd: 'C:\\work\\app', env: { Path: 'C:\\work\\app\\bin;tools;"C:\\Program Files\\nodejs"' } };
  const real = 'C:\\Program Files\\nodejs\\node.exe';

  test('Windows: a node.exe in the current folder comes first, and is never the one started', () => {
    const planted = 'C:\\work\\app\\node.exe';
    const opts = { ...win, ...at(planted, real) };
    assert.deepEqual(programsOnPath('node', opts)[0], { file: planted, relative: true, trusted: false });
    assert.equal(findProgram('node', opts), real);
    assert.throws(() => findProgram('node', { ...win, ...at(planted) }), { code: 'ENOENT' });
  });

  test('Windows: a relative Path entry is not trusted, and a .cmd is not a program', () => {
    assert.equal(programsOnPath('git', { ...win, ...at('C:\\work\\app\\tools\\git.exe') })[0].trusted, false);
    assert.deepEqual(programsOnPath('git', { ...win, ...at('C:\\work\\app\\git.cmd') }), []);
  });

  test('POSIX: relative and empty entries, and the project, are skipped; a sibling is not the project', { skip: !POSIX }, () => {
    const parent = tempDir();
    const project = path.join(parent, 'app');
    const tools = path.join(parent, 'app-tools');
    for (const d of [project, tools]) { fs.mkdirSync(d); fs.writeFileSync(path.join(d, 'tool'), '', { mode: 0o755 }); }
    const look = (PATH) => findProgram('tool', { env: { PATH }, cwd: project });
    assert.equal(look(`.::${project}:${tools}`), path.join(tools, 'tool'));
    assert.throws(() => look(`.::${project}`), { code: 'ENOENT' });
    fs.mkdirSync(path.join(project, '..bin'));
    fs.writeFileSync(path.join(project, '..bin', 'tool'), '', { mode: 0o755 });
    assert.throws(() => look(path.join(project, '..bin')), { code: 'ENOENT' }, 'a folder named ..bin is inside');
    fs.symlinkSync(path.join(project, 'tool'), path.join(tools, 'alias'));
    assert.throws(() => findProgram('alias', { env: { PATH: tools }, cwd: project }), { code: 'ENOENT' }, 'a link back into the project is the project');
    fs.chmodSync(path.join(tools, 'tool'), 0o644);
    assert.throws(() => look(tools), { code: 'ENOENT' }, 'not executable, so not what the system would start');
  });

  test('POSIX: `claude --version` starts an absolute path', { skip: !POSIX }, () => {
    const dir = tempDir();
    fs.writeFileSync(path.join(dir, 'claude'), '', { mode: 0o755 });
    assert.equal(planCommand('claude', ['--version'], { env: { PATH: `.:${dir}` } }).command, path.join(dir, 'claude'));
    assert.throws(() => planCommand('claude', ['--version'], { env: { PATH: '.' } }), { code: 'ENOENT' });
  });
});
