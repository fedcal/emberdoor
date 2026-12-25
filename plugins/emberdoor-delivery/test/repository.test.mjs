// M153 · which addresses are the repository of the delivery file. Everything that is not a plain https or ssh address of it is not.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import { loadPlatforms } from '../lib/data.mjs';
import { repositoryOf } from '../lib/repository.mjs';

const platforms = loadPlatforms();
const of = (provider, repository, more = {}) => repositoryOf({ provider, repository, ...more }, platforms);

const TABLE = {
  github: {
    is: of('github', 'example/orders'),
    yes: ['https://github.com/example/orders', 'https://github.com/example/orders.git', 'https://github.com/example/orders/', 'https://GitHub.com/Example/Orders.git', 'https://user:word@github.com/example/orders.git', 'https://github.com:443/example/orders',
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
    no: ['https://dev.azure.com/example/shop/orders', 'https://dev.azure.com/example/other/_git/orders', 'git@ssh.dev.azure.com:v2/example/shop/orders'],
  },
  'a server of its own': {
    is: of('gitlab', 'group/orders', { site: 'https://git.example.org' }),
    yes: ['https://git.example.org/group/orders.git', 'git@git.example.org:group/orders.git', 'ssh://git@git.example.org:2222/group/orders.git'],
    no: ['https://gitlab.com/group/orders.git', 'https://git.example.org:8443/group/orders'],
  },
};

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
    'https://github.com:8443/', 'https://example.org/https://github.com/', 'ssh://github.com/', 'github.com', 'https://github.com/?x', 'https://github.com/\n']) assert.equal(ofItsHost(a), false, a);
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
