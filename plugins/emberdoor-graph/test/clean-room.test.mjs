/** REQ-GRAPH-033: the tool this plugin was compared with is named only where decisions and history are published. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const NAME = ['graph', 'ify'].join('');
const ALLOWED = ['en', 'it'].flatMap((loc) => ['changelog', 'decisions', 'roadmap'].map((p) => `site/src/content/docs/${loc}/project/${p}.md`));
const git = (...args) => spawnSync('git', ['-C', ROOT, ...args], { encoding: 'utf8' });

test('the name appears in the published history alone, and the package is not here', { skip: fs.existsSync(path.join(ROOT, '.git')) ? false : 'not a source checkout' }, () => {
  const found = git('grep', '-il', '--untracked', NAME, '--', 'plugins', 'site', 'README.md', 'README.it.md', 'NOTICE');
  assert.equal(found.status, 0, found.stderr);
  assert.deepEqual(found.stdout.trim().split('\n').sort(), ALLOWED);
  assert.equal(git('ls-files').stdout.split('\n').filter((f) => f.toLowerCase().includes(`${NAME}y`)).length, 0);
});
