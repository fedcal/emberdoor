import { test } from 'node:test';
import assert from 'node:assert/strict';
import { childEnvironment, resolveSearchPath, searchDirectories } from '../../src/computer/environment.mjs';

test('keys and tokens in the app environment are not passed to the programs it starts', () => {
  const env = childEnvironment({ HOME: '/h', ANTHROPIC_API_KEY: 'x', GITHUB_TOKEN: 'y', NODE_OPTIONS: '--inspect', AI_AGENT: 'z', PATH: '/old' }, '/new');
  assert.deepEqual(env, { HOME: '/h', PATH: '/new' });
});

test('on Windows the variable is found whatever its case', () => {
  assert.deepEqual(childEnvironment({ SystemRoot: 'C:\\Windows', Path: 'x' }, 'C:\\bin'), { SYSTEMROOT: 'C:\\Windows', PATH: 'C:\\bin' });
});

test('empty and relative entries, which mean the current directory, are not searched', () => {
  assert.deepEqual(searchDirectories(':/a:.:bin:/b', 'linux'), ['/a', '/b']);
  assert.deepEqual(searchDirectories('C:\\a;.;"D:\\b c";bin;', 'win32'), ['C:\\a', 'D:\\b c']);
});

const shellSays = (stdout) => async () => ({ code: 0, stdout, stderr: '', reason: null });
const base = { env: { SHELL: '/bin/zsh', PATH: '/usr/bin' }, platform: 'darwin', home: '/h' };

test('the login shell supplies the PATH, whatever its start-up files print', async () => {
  const run = shellSays('welcome!\n__emberdoor_path__\n/opt/node/bin:/usr/bin\n__emberdoor_path__\nbye\n');
  assert.equal(await resolveSearchPath({ ...base, run }), '/opt/node/bin:/usr/bin');
});

test('a shell that answers nothing useful leaves the PATH of the app', async () => {
  for (const out of ['', '__emberdoor_path__\n__emberdoor_path__', '__emberdoor_path__\na\nb\n__emberdoor_path__']) {
    assert.equal(await resolveSearchPath({ ...base, run: shellSays(out) }), '/usr/bin', JSON.stringify(out));
  }
});

test('no shell is started on Windows, nor one named by a relative path', async () => {
  const run = async () => assert.fail('a shell was started');
  assert.equal(await resolveSearchPath({ ...base, platform: 'win32', run }), '/usr/bin');
  assert.equal(await resolveSearchPath({ ...base, env: { SHELL: 'zsh', PATH: '/p' }, run }), '/p');
});
