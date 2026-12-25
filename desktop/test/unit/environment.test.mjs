import { test } from 'node:test';
import assert from 'node:assert/strict';
import { childEnvironment, readShell, searchDirectories } from '../../src/computer/environment.mjs';

test('keys and tokens in the app environment are not passed to the programs it starts', () => {
  const env = childEnvironment({ HOME: '/h', ANTHROPIC_API_KEY: 'x', GITHUB_TOKEN: 'y', NODE_OPTIONS: '--inspect', AI_AGENT: 'z', PATH: '/old' }, '/new', 'linux');
  assert.deepEqual(env, { HOME: '/h', PATH: '/new', NoDefaultCurrentDirectoryInExePath: '1', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' });
});

test('on Windows the variable is found whatever its case', () => {
  assert.deepEqual(childEnvironment({ SystemRoot: 'C:\\Windows', Path: 'x' }, 'C:\\bin', 'win32'), { SYSTEMROOT: 'C:\\Windows', PATH: 'C:\\bin', NoDefaultCurrentDirectoryInExePath: '1', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' });
});

test('only absolute directories are passed on', () => {
  assert.equal(childEnvironment({}, '.:bin::/usr/bin', 'linux').PATH, '/usr/bin');
  assert.equal(childEnvironment({}, '.;C:\\bin;;tools', 'win32').PATH, 'C:\\bin');
});

test('empty and relative entries, which mean the current directory, are not searched', () => {
  assert.deepEqual(searchDirectories(':/a:.:bin:/b', 'linux'), ['/a', '/b']);
  assert.deepEqual(searchDirectories('C:\\a;.;"D:\\b c";bin;', 'win32'), ['C:\\a', 'D:\\b c']);
});

const shellSays = (stdout) => async () => ({ code: 0, stdout, stderr: '', reason: null });
const base = { env: { SHELL: '/bin/zsh', PATH: '/usr/bin' }, platform: 'darwin', home: '/h' };

test('the login shell supplies the PATH, whatever its start-up files print', async () => {
  const run = shellSays('welcome!\n__emberdoor_path__\n/opt/node/bin:/usr/bin\n__emberdoor_path__\n/work/claude\n__emberdoor_path__\nbye\n');
  assert.deepEqual(await readShell({ ...base, run }), { searchPath: '/opt/node/bin:/usr/bin', claudeDirectory: '/work/claude' });
});

test('a shell that answers nothing useful leaves the PATH of the app', async () => {
  for (const out of ['', '__emberdoor_path__\n__emberdoor_path__', '__emberdoor_path__\na\nb\n__emberdoor_path__']) {
    assert.deepEqual(await readShell({ ...base, run: shellSays(out) }), { searchPath: '/usr/bin', claudeDirectory: null }, JSON.stringify(out));
  }
});

test('no shell is started on Windows, nor one named by a relative path', async () => {
  const run = async () => assert.fail('a shell was started');
  assert.equal((await readShell({ ...base, platform: 'win32', run })).searchPath, '/usr/bin');
  assert.equal((await readShell({ ...base, env: { SHELL: 'zsh', PATH: '/p' }, run })).searchPath, '/p');
});

test('a folder of Claude Code that is not a whole path counts for nothing: it would be one inside the project', async () => {
  const says = (folder) => async () => ({ stdout: `__emberdoor_path__\n/usr/bin\n__emberdoor_path__\n${folder}\n__emberdoor_path__`, code: 0 });
  for (const folder of ['conf', './conf', '../conf', '~/conf']) {
    const env = { PATH: '/usr/bin', SHELL: '/bin/zsh', CLAUDE_CONFIG_DIR: folder };
    assert.equal((await readShell({ env, platform: 'linux', home: '/h', run: says(folder) })).claudeDirectory, null, folder);
    assert.equal(childEnvironment(env, '/usr/bin', 'linux').CLAUDE_CONFIG_DIR, undefined, `${folder}, for the programs that are started`);
  }
  assert.equal((await readShell({ env: { Path: 'C:\\a', CLAUDE_CONFIG_DIR: 'conf' }, platform: 'win32', home: 'C:\\h' })).claudeDirectory, null);
  assert.equal(childEnvironment({ CLAUDE_CONFIG_DIR: '/work/claude' }, '/usr/bin', 'linux').CLAUDE_CONFIG_DIR, '/work/claude');
});
