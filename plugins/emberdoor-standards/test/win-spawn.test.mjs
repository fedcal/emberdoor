// This plugin's copy of win-spawn.mjs: which program is started, and what cmd.exe is never handed.
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';

import { cmdUnsafe, planCommand, planSpawn, resolveWindowsCommand } from '../scripts/win-spawn.mjs';

const env = { Path: 'C:\\tools;.;bin;\\rooted;"C:\\more"', PATHEXT: '.EXE;.CMD', ComSpec: 'C:\\Windows\\System32\\cmd.exe' };
const holding = (...files) => (f) => files.includes(f);
const win = (file, extra = {}) => ({ platform: 'win32', env: { ...env, ...extra }, exists: holding(file) });

test('an argument cmd.exe would read is refused, with the reason', () => {
  assert.equal(cmdUnsafe('--model=x y'), null);
  for (const arg of ['a&b', 'a|b', '%PATH%', 'a"b', 'a\nb', 'a^b', 'a!b', '<', '>']) assert.equal(cmdUnsafe(arg), 'contains a character cmd.exe interprets', arg);
  assert.match(cmdUnsafe('C:\\dir\\'), /ends in a backslash/);
});

test('only absolute Path entries are searched, and a path is never searched for', () => {
  const tried = [];
  assert.equal(resolveWindowsCommand('claude', env, (f) => { tried.push(f); return false; }), null);
  assert.deepEqual(tried, ['C:\\tools\\claude.EXE', 'C:\\tools\\claude.CMD', 'C:\\more\\claude.EXE', 'C:\\more\\claude.CMD']);
  assert.equal(resolveWindowsCommand('claude', env, holding('C:\\more\\claude.EXE')), 'C:\\more\\claude.EXE');
  assert.equal(resolveWindowsCommand('claude.cmd', env, holding('C:\\tools\\claude.cmd')), 'C:\\tools\\claude.cmd');
  assert.equal(resolveWindowsCommand('bin\\claude', env, () => true), null);
  assert.equal(resolveWindowsCommand('claude', env, () => true, (f) => f.startsWith('C:\\more')), 'C:\\more\\claude.EXE');
});

test('a program is started as it is', () => {
  const plan = planSpawn('claude', 'do it', ['--json'], win('C:\\tools\\claude.EXE'));
  assert.deepEqual(plan, { command: 'C:\\tools\\claude.EXE', args: ['-p', 'do it', '--json'], stdin: null, options: {} });
  assert.deepEqual(planCommand('claude', ['--version'], win('C:\\tools\\claude.EXE')).args, ['--version']);
});

test('a shim goes through cmd.exe, and the prompt goes to stdin', () => {
  const plan = planSpawn('claude', 'a & b', ['--json'], win('C:\\tools\\claude.CMD'));
  assert.equal(plan.command, env.ComSpec);
  assert.deepEqual(plan.args, ['/d', '/v:off', '/s', '/c', '""C:\\tools\\claude.CMD" "-p" "--json""']);
  assert.equal(plan.stdin, 'a & b');
  assert.deepEqual(plan.options, { windowsVerbatimArguments: true });
  const version = planCommand('claude', ['--version'], win('C:\\tools\\claude.CMD', { ComSpec: 'cmd.exe', SystemRoot: 'D:\\Win' }));
  assert.equal(version.command, path.win32.join('D:\\Win', 'System32', 'cmd.exe'));
  assert.equal(version.args.at(-1), '""C:\\tools\\claude.CMD" "--version""');
  assert.equal(version.stdin, null);
});

test('a shim with an unsafe argument, or with no cmd.exe to run it, is not planned', () => {
  const shim = 'C:\\tools\\claude.CMD';
  assert.throws(() => planSpawn('claude', 'x', ['a&b'], win(shim)), /cannot be passed safely through cmd\.exe .*"a&b"/);
  assert.throws(() => planCommand('claude', ['%x%'], win(shim)), /cannot be passed safely/);
  assert.throws(() => planCommand('claude', [], win(shim, { ComSpec: '\\cmd.exe' })), /cannot locate cmd\.exe/);
});

test('nothing on Path: ENOENT, never a bare name handed to the system', () => {
  const nowhere = { platform: 'win32', env, exists: () => false };
  assert.throws(() => planSpawn('claude', 'x', [], nowhere), (e) => e.code === 'ENOENT' && /not found on Path/.test(e.message));
  assert.throws(() => planCommand('claude', [], nowhere), { code: 'ENOENT', skipped: null });
});
