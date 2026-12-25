// M153 · which addresses are the repository of the delivery file. Everything that is not a plain https or ssh address of it is not.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';

import { loadPlatforms } from '../lib/data.mjs';
import { repositoryOf } from '../lib/repository.mjs';
import { cleanEnv, cleanTemps, tempDir } from './fixtures/project.mjs';

after(cleanTemps);

const platforms = loadPlatforms();
const of = (provider, repository, more = {}) => repositoryOf({ provider, repository, ...more }, platforms);

const TABLE = {
  github: {
    is: of('github', 'example/orders'),
    yes: ['https://github.com/example/orders', 'https://github.com/example/orders.git', 'https://github.com/example/orders/', 'https://GitHub.com/Example/Orders.git', 'https://user:word@github.com/example/orders.git', 'https://x-access-token:ghs_aB1-c.d_e~f@github.com/example/orders.git', 'https://github.com:443/example/orders',
      'git@github.com:example/orders.git', 'github.com:example/orders', 'ssh://git@github.com/example/orders.git', 'ssh://git@ssh.github.com:443/example/orders.git'],
    no: ['', '.', './assets.git', '/example/orders', 'C:/example/orders', 'C:\\example\\orders', 'example/orders', 'file:///github.com/example/orders', 'ext::sh -c true', 'https::https://github.com/example/orders',
      'http://github.com/example/orders', 'git://github.com/example/orders', 'https://github.com/other/orders', 'https://github.com/x/example/orders', 'https://github.com/example/orders/x', 'https://github.com/example/orders.git.git',
      'https://github.com.example.org/example/orders', 'https://example.org/github.com/example/orders', 'https://github.com@example.org/example/orders', 'https://github.com:8443/example/orders', 'git@example.org:example/orders.git',
      'https://github.com/example/x/../orders', 'https://github.com//example/orders', 'https://github.com/example/orders?x=1', 'https://github.com/example/orders#x', 'https://github.com/example%2forders', 'https://github.com/example/orders\n',
      '-oProxyCommand=x:example/orders', 'ssh://-oProxyCommand=x/example/orders', 'ssh.dev.azure.com:example/orders'],
  },
  gitlab: {
    is: of('gitlab', 'group/sub/orders'),
    yes: ['https://gitlab.com/group/sub/orders.git', 'git@gitlab.com:group/sub/orders.git'],
    no: ['https://gitlab.com/sub/orders', 'https://gitlab.com/group/orders', 'https://github.com/group/sub/orders'],
  },
  'azure-devops': {
    is: of('azure-devops', 'example/shop/orders'),
    yes: ['https://dev.azure.com/example/shop/_git/orders', 'https://example@dev.azure.com/example/shop/_git/orders', 'git@ssh.dev.azure.com:v3/example/shop/orders'],
    no: ['https://dev.azure.com/example/shop/orders', 'https://dev.azure.com/example/shop/_git/orders%20', 'https://dev.azure.com/example%2Fshop/_git/orders', 'https://dev.azure.com/example/other/_git/orders', 'git@ssh.dev.azure.com:v2/example/shop/orders'],
  },
  'a name with a space': {
    is: of('azure-devops', 'example/my shop/orders'),
    yes: ['https://dev.azure.com/example/my%20shop/_git/orders', 'git@ssh.dev.azure.com:v3/example/my%20shop/orders'],
    no: ['https://dev.azure.com/example/my shop/_git/orders', 'https://dev.azure.com/example/my+shop/_git/orders', 'https://dev.azure.com/example/my%2520shop/_git/orders', 'https://dev.azure.com/example/myshop/_git/orders'],
  },
  'a server of its own': {
    is: of('gitlab', 'group/orders', { site: 'https://git.example.org' }),
    yes: ['https://git.example.org/group/orders.git', 'git@git.example.org:group/orders.git', 'ssh://git@git.example.org:2222/group/orders.git'],
    no: ['https://gitlab.com/group/orders.git', 'https://git.example.org:8443/group/orders'],
  },
};

/** Each names a host in one reading and another one in another, or holds something that not every program reads in the same way. */
const TWO_READINGS = (() => {
  const before = ['#', '?', '\\', '%23', ';', '/', '/#', ':#', ':x#', 'x?', ':80#', '%40', '%2f', '%5c', '%00', ' ', '\t', '\n', '\r', '\0', '\u007f', '\u00a0', '\u2028', '\uff0f', '&', '=', '+', ',', '!', '$', '*', "'", '"', '(', '[', '{', '|', '<', '^', '`'];
  const inPath = ['\\', '%5c', '%40', '@', '#', '?', ';', ' ', '\t', '\n', '\r', '\0', '%00', '%0a', '%2e%2e/', ':', '*', '~', '\u00e9'];
  return [
    ...before.map((c) => `https://example.org${c}@github.com/example/orders.git`),
    ...before.map((c) => `https://user:word${c}@github.com/example/orders.git`),
    ...before.map((c) => `https://github.com${c}@example.org/example/orders.git`),
    ...before.map((c) => `https://github.com${c}example.org/example/orders.git`),
    ...before.flatMap((c) => [`ssh://example.org${c}@github.com/example/orders.git`, `ssh://github.com${c}example.org/example/orders.git`, `example.org${c}@github.com:example/orders.git`, `github.com${c}example.org:example/orders.git`]),
    ...inPath.flatMap((c) => ['https://github.com/', 'ssh://git@github.com/', 'git@github.com:'].flatMap((start) => [`${start}${c}example/orders.git`, `${start}example/${c}orders.git`, `${start}example/orders.git${c}`, `${start}example/orders${c}.git`])),
    ...[' ', '\t', '\n', '\r', '\u00a0', '\ufeff', '\0'].map((c) => `${c}https://github.com/example/orders.git`),
    'https://a@b@github.com/example/orders.git', 'https://a:b:c@github.com/example/orders.git', 'https://@github.com/example/orders.git', 'https://:word@github.com/example/orders.git', 'https://user%40example.org@github.com/example/orders.git',
    'https:///github.com/example/orders.git', 'https:/github.com/example/orders.git', 'https:github.com/example/orders.git', 'https:\\\\github.com\\example\\orders.git', 'HTTPS://github.com/example/orders.git',
    'https://github.com./example/orders.git', 'https://.github.com/example/orders.git', 'https://github..com/example/orders.git', 'https://[github.com]/example/orders.git', 'https://github.com:/example/orders.git', 'https://github.com:0443/example/orders.git', 'https://github.com:443:80/example/orders.git', 'https://github.com:4430/example/orders.git',
    'https://\u0261ithub.com/example/orders.git', 'https://github\u3002com/example/orders.git', '[github.com]:example/orders.git', '[git@github.com:22]:example/orders.git', 'ssh://git:word@github.com/example/orders.git', 'git+ssh://git@github.com/example/orders.git',
  ];
})();

test('an address that another program could read in another way is refused, whatever this one would make of it', () => {
  for (const a of TWO_READINGS) assert.equal(TABLE.github.is.accepts(a), false, JSON.stringify(a));
});

/**
 * Where git itself goes. For https it asks a proxy on this machine, which writes down the host and answers no; for ssh a
 * script writes down what it was given. So nothing leaves this machine and no name is looked up.
 */
async function whereGitGoes(addresses) {
  const asked = [];
  const proxy = net.createServer((s) => { s.on('error', () => {}); s.once('data', (d) => { asked.push(/^CONNECT (\S+)/.exec(d.toString('latin1'))?.[1] ?? 'something else'); s.end('HTTP/1.1 403 no\r\nContent-Length: 0\r\n\r\n'); }); });
  await new Promise((ok) => { proxy.listen(0, '127.0.0.1', ok); });
  const dir = tempDir();
  const posix = (at) => at.replaceAll('\\', '/');
  fs.writeFileSync(path.join(dir, 'ssh.sh'), `printf '%s\\n' "$@" > '${posix(path.join(dir, 'ssh.txt'))}'\nexit 1\n`);
  const at = `http://127.0.0.1:${proxy.address().port}`;
  const env = { ...cleanEnv(), https_proxy: at, HTTPS_PROXY: at, http_proxy: at, ALL_PROXY: at, no_proxy: '', NO_PROXY: '', GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0', GIT_SSH_VARIANT: 'ssh', GIT_SSH_COMMAND: `sh '${posix(path.join(dir, 'ssh.sh'))}'` };
  const went = {};
  try {
    for (const a of addresses) {
      asked.length = 0;
      fs.rmSync(path.join(dir, 'ssh.txt'), { force: true });
      await new Promise((ok, no) => { spawn('git', ['ls-remote', a], { cwd: dir, env, stdio: 'ignore' }).on('error', no).on('close', ok); });
      const ssh = fs.existsSync(path.join(dir, 'ssh.txt')) ? fs.readFileSync(path.join(dir, 'ssh.txt'), 'utf8').split('\n').filter(Boolean) : null;
      // The host is the last word before the command that the other side has to start.
      went[a] = [...new Set(asked), ...(ssh ? [ssh[ssh.findIndex((w) => w.startsWith('git-upload-pack')) - 1].replace(/^[^@]*@/, '')] : [])];
    }
  } finally { proxy.close(); }
  return went;
}

test('git goes to the host of the repository for each address that is accepted, and elsewhere for the ones that fooled an earlier reading', async () => {
  const hosts = { github: ['github.com', 'ssh.github.com'], gitlab: ['gitlab.com'], 'azure-devops': ['dev.azure.com', 'ssh.dev.azure.com'], 'a name with a space': ['dev.azure.com', 'ssh.dev.azure.com'], 'a server of its own': ['git.example.org'] };
  for (const [name, { yes }] of Object.entries(TABLE)) {
    for (const [address, went] of Object.entries(await whereGitGoes(yes))) {
      assert.equal(went.length, 1, `${address}: ${went}`);
      assert.ok(hosts[name].includes(went[0].replace(/:443$/, '').toLowerCase()), `${address}: ${went}`);
    }
  }
  const fooled = ['#', '?'].map((c) => `https://example.org${c}@github.com/example/orders.git`);
  assert.deepEqual(Object.values(await whereGitGoes(fooled)), [['example.org:443'], ['example.org:443']]);
});

describe('accepts', () => {
  for (const [name, { is, yes, no }] of Object.entries(TABLE)) {
    test(name, () => {
      for (const a of yes) assert.equal(is.accepts(a), true, a);
      for (const a of no) assert.equal(is.accepts(a), false, a);
    });
  }

  test('every address that the data gives is one it accepts', () => {
    for (const provider of Object.keys(platforms.forge)) {
      const forge = { provider, repository: 'one/two/three' };
      for (const [kind, more] of [['public', {}], ['ownServer', { site: 'https://git.example.org' }]]) {
        const values = { ...more, host: 'git.example.org', repository: forge.repository, folder: 'one/two', name: 'three' };
        for (const form of platforms.forge[provider].addresses[kind]) {
          const address = form.replace(/\{(\w+)\}/g, (_, k) => values[k]);
          assert.equal(repositoryOf({ ...forge, ...more }, platforms).accepts(address), true, address);
        }
      }
    }
  });
});

test('ofItsHost: a header may be named for the host over https, and for no other address', () => {
  const { ofItsHost } = TABLE.github.is;
  for (const a of ['https://github.com/', 'https://github.com', 'https://GITHUB.com/', 'https://github.com:443/', 'https://github.com/example/orders']) assert.equal(ofItsHost(a), true, a);
  for (const a of ['', 'https://', 'https://*', 'https://*.github.com/', 'https://*.com/', 'http://github.com/', 'https://user@github.com/', 'https://github.com@example.org/', 'https://github.com.example.org/', 'https://api.github.com/', 'https://ssh.github.com/',
    'https://github.com:8443/', 'https://example.org/https://github.com/', 'ssh://github.com/', 'github.com', 'https://github.com/?x', 'https://github.com/\n', 'https://example.org#@github.com/', 'https://example.org?@github.com/', 'https://example.org\\@github.com/', 'https://github.com\\@example.org/', 'https://github.com/\\', 'https://github.com/ x', 'https://github.com/%40']) assert.equal(ofItsHost(a), false, a);
  const own = TABLE['a server of its own'].is;
  assert.deepEqual([own.ofItsHost('https://git.example.org/'), own.ofItsHost('https://gitlab.com/')], [true, false]);
  const port = of('github', 'example/orders', { site: 'https://git.example.org:8443' });
  assert.deepEqual([port.ofItsHost('https://git.example.org:8443/'), port.ofItsHost('https://git.example.org/')], [true, false]);
});

test('the key is one for each repository, and a file that names none gives nothing', () => {
  assert.equal(of('github', 'Example/Orders').key, of('github', 'example/orders').key);
  assert.notEqual(of('gitlab', 'example/orders').key, of('github', 'example/orders').key);
  assert.notEqual(of('gitlab', 'example/orders', { site: 'https://git.example.org' }).key, of('gitlab', 'example/orders').key);
  for (const forge of [null, undefined, {}, { provider: 'github' }, { provider: 'toString', repository: 'a/b' }]) assert.equal(repositoryOf(forge, platforms), null);
});
