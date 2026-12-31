// Windows portability, simulated so the regressions fail on any OS (ROADMAP M04).
// Real Windows behaviour is only confirmed by the Windows CI legs.
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { resolveMacros } from '../../../scripts/lib/macros.mjs';
import { planSpawn, resolveWindowsCommand } from '../scripts/win-spawn.mjs';


describe('resolveMacros (install --mode local)', () => {
  const winRoot = 'D:\\a\\emberdoor\\emberdoor\\plugins\\emberdoor-core';
  const hooksText = '{"hooks":{"SessionStart":[{"hooks":[{"command":"node","args":["${CLAUDE_PLUGIN_ROOT}/hooks/session-start.mjs"]}]}]}}';

  test('the old text-substitution approach produces invalid JSON for a Windows path', () => {
    assert.throws(() => JSON.parse(hooksText.replaceAll('${CLAUDE_PLUGIN_ROOT}', winRoot)), SyntaxError,
      'this is the bug: a lone backslash inside a JSON string literal');
  });

  test('substituting into parsed values keeps backslashes verbatim', () => {
    const out = resolveMacros(JSON.parse(hooksText), { CLAUDE_PLUGIN_ROOT: winRoot });
    assert.equal(out.hooks.SessionStart[0].hooks[0].args[0], `${winRoot}/hooks/session-start.mjs`);
  });

  test('replacement text is literal: $-patterns in a path are not interpreted', () => {
    const out = resolveMacros({ a: ['${X}/y'] }, { X: 'C:\\$&\\$1' });
    assert.deepEqual(out, { a: ['C:\\$&\\$1/y'] });
  });

  test('non-string values and unrelated keys are untouched, and the input is not mutated', () => {
    const input = { n: 1, b: true, z: null, s: '${KEEP}', nested: { list: ['${X}'] } };
    const out = resolveMacros(input, { X: 'v' });
    assert.deepEqual(out, { n: 1, b: true, z: null, s: '${KEEP}', nested: { list: ['v'] } });
    assert.equal(input.nested.list[0], '${X}');
  });
});

describe('planSpawn (fanout.mjs on Windows)', () => {
  const env = { Path: 'C:\\tools;C:\\npm', PATHEXT: '.COM;.EXE;.BAT;.CMD', ComSpec: 'C:\\Windows\\System32\\cmd.exe' };
  const flags = ['--output-format', 'json', '--allowedTools', 'Read'];
  const on = (...present) => (p) => present.includes(p);

  test('POSIX spawns the program found on PATH with the prompt in argv', () => {
    const plan = planSpawn('claude', 'hi', flags, { platform: 'linux', env: { PATH: '/opt/tools' }, exists: on('/opt/tools/claude') });
    assert.deepEqual(plan, { command: '/opt/tools/claude', args: ['-p', 'hi', ...flags], stdin: null, options: {} });
  });

  test('PATH is found under its Windows spelling `Path`', () => {
    assert.equal(resolveWindowsCommand('claude', env, on('C:\\npm\\claude.CMD')), 'C:\\npm\\claude.CMD');
  });

  test('a native claude.exe is spawned directly with the prompt in argv', () => {
    const plan = planSpawn('claude', 'hi', flags, { platform: 'win32', env, exists: on('C:\\tools\\claude.EXE') });
    assert.equal(plan.command, 'C:\\tools\\claude.EXE');
    assert.deepEqual(plan.args, ['-p', 'hi', ...flags]);
    assert.equal(plan.stdin, null);
  });

  test('a claude.cmd shim goes through cmd.exe and the prompt travels on stdin, never in the command line', () => {
    const prompt = 'audit {"id":"a&b"} & calc.exe\n%PATH%';
    const plan = planSpawn('claude', prompt, flags, { platform: 'win32', env, exists: on('C:\\npm\\claude.CMD') });
    assert.equal(plan.command, 'C:\\Windows\\System32\\cmd.exe');
    assert.equal(plan.stdin, prompt);
    assert.equal(plan.options.windowsVerbatimArguments, true);
    assert.doesNotMatch(plan.args.join(' '), /calc\.exe|%PATH%/);
    assert.deepEqual(plan.args.slice(0, 4), ['/d', '/v:off', '/s', '/c']);
    assert.equal(plan.args[4], '""C:\\npm\\claude.CMD" "-p" "--output-format" "json" "--allowedTools" "Read""');
  });

  test('a flag that cannot be quoted for cmd.exe is refused rather than passed through', () => {
    assert.throws(
      () => planSpawn('claude', 'hi', ['--model', 'x" & calc'], { platform: 'win32', env, exists: on('C:\\npm\\claude.CMD') }),
      /cannot be passed safely/);
  });

  test('a missing CLI throws ENOENT instead of handing a bare name to spawn', () => {
    assert.throws(
      () => planSpawn('claude', 'hi', flags, { platform: 'win32', env, exists: () => false }),
      (err) => err.code === 'ENOENT' && /never searched/.test(err.message));
  });

  test('relative, empty and drive-relative Path entries are never searched (no current-directory lookup)', () => {
    const seen = [];
    const probe = (p) => { seen.push(p); return true; };
    const hostile = { Path: '.;;bin;.\\tools;\\rooted;C:relative;C:\\npm', PATHEXT: '.CMD' };
    assert.equal(resolveWindowsCommand('claude', hostile, probe), 'C:\\npm\\claude.CMD');
    assert.deepEqual(seen, ['C:\\npm\\claude.CMD']);
    assert.throws(() => planSpawn('claude', 'hi', flags, { platform: 'win32', env: { Path: '.;bin' }, exists: () => true }),
      (err) => err.code === 'ENOENT');
  });

  test('a name with a path component is not searched for', () => {
    assert.equal(resolveWindowsCommand('.\\claude', env, () => true), null);
    assert.equal(resolveWindowsCommand('C:\\x\\claude', env, () => true), null);
  });

  test('every cmd.exe metacharacter, a line break and a trailing backslash are refused, not escaped', () => {
    const shim = { platform: 'win32', env, exists: on('C:\\npm\\claude.CMD') };
    for (const bad of ['a"b', '%PATH%', 'x!y!', 'a^b', 'a&b', 'a|b', 'a<b', 'a>b', 'a\nb', 'a\rb', 'C:\\cfg\\']) {
      assert.throws(() => planSpawn('claude', 'hi', ['--mcp-config', bad], shim), /cannot be passed safely/, JSON.stringify(bad));
    }
    assert.doesNotThrow(() => planSpawn('claude', 'hi', ['--mcp-config', 'C:\\cfg\\mcp.json'], shim));
  });

  test('the resolved shim path is screened too', () => {
    const odd = { Path: 'C:\\Users\\a&b\\npm', PATHEXT: '.CMD', ComSpec: env.ComSpec };
    assert.throws(() => planSpawn('claude', 'hi', flags, { platform: 'win32', env: odd, exists: () => true }), /cannot be passed safely/);
  });

  test('cmd.exe comes from an absolute ComSpec, else SystemRoot, never a bare name', () => {
    const shimAt = on('C:\\npm\\claude.CMD');
    const viaRoot = planSpawn('claude', 'hi', flags, { platform: 'win32', env: { Path: 'C:\\npm', ComSpec: 'cmd.exe', SystemRoot: 'C:\\Windows' }, exists: shimAt });
    assert.equal(viaRoot.command, 'C:\\Windows\\System32\\cmd.exe');
    assert.throws(() => planSpawn('claude', 'hi', flags, { platform: 'win32', env: { Path: 'C:\\npm' }, exists: shimAt }), /cannot locate cmd\.exe/);
  });
});
