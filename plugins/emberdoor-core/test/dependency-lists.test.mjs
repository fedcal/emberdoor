// The lists of the packages that build the site and the desktop app (flow F08, issue 437): made from the lock file alone, the same
// each time, and out of date as soon as the lock file changes.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { listOfLock } from '../../../scripts/lib/lock-parts.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SCRIPT = path.join(ROOT, 'scripts', 'dependency-lists.mjs');
const at = (name, version, more = {}) => ({ version, resolved: `https://registry.npmjs.org/${name}/-/${name}-${version}.tgz`, integrity: `sha512-${Buffer.from(name).toString('base64')}`, license: 'MIT', ...more });
const lock = (packages = {}) => JSON.stringify({
  name: 'x', lockfileVersion: 3,
  packages: {
    '': { name: 'the-site', version: '0.1.0', license: 'Apache-2.0', dependencies: { a: '^1.0.0' }, devDependencies: { d: '1.0.0' } },
    'node_modules/a': at('a', '1.0.0', { dependencies: { b: '^2.0.0' }, optionalDependencies: { gone: '1.0.0' } }),
    'node_modules/a/node_modules/b': at('b', '2.0.0', { license: 'MIT AND ISC' }),
    'node_modules/b': at('b', '1.0.0', { dev: true }),
    'node_modules/@s/c': at('c', '3.0.0', { optional: true, license: undefined }),
    'node_modules/d': at('d', '1.0.0', { dev: true, dependencies: { b: '^1.0.0', '@s/c': '*' } }),
    ...packages,
  },
});

test('each package has its version, licence, origin and what it needs, resolved as npm resolves it', () => {
  const bom = listOfLock(lock());
  const part = (ref) => bom.components.find((c) => c['bom-ref'] === ref);
  assert.deepEqual(bom.components.map((c) => c['bom-ref']), ['@s/c@3.0.0', 'a@1.0.0', 'b@1.0.0', 'b@2.0.0', 'd@1.0.0']);
  assert.equal(part('@s/c@3.0.0').purl, 'pkg:npm/%40s/c@3.0.0');
  assert.deepEqual(part('a@1.0.0').licenses, [{ license: { id: 'MIT' } }]);
  assert.deepEqual(part('b@2.0.0').licenses, [{ expression: 'MIT AND ISC' }]);
  assert.equal(part('@s/c@3.0.0').licenses, undefined, 'a licence that is not stated is not made up');
  assert.deepEqual([part('@s/c@3.0.0').scope, part('a@1.0.0').scope], ['optional', 'required']);
  assert.ok(part('d@1.0.0').properties.some((p) => p.name === 'cdx:npm:package:development'));
  assert.deepEqual(part('a@1.0.0').hashes, [{ alg: 'SHA-512', content: Buffer.from('a').toString('hex') }]);
  const needs = Object.fromEntries(bom.dependencies.map((d) => [d.ref, d.dependsOn]));
  assert.deepEqual(needs['the-site@0.1.0'], ['a@1.0.0', 'd@1.0.0']);
  assert.deepEqual(needs['a@1.0.0'], ['b@2.0.0'], 'the copy inside a, not the one at the top');
  assert.deepEqual(needs['d@1.0.0'], ['@s/c@3.0.0', 'b@1.0.0']);
});

test('the list is the same each time, on each system, and changes with the lock file', () => {
  assert.deepEqual(listOfLock(lock()), listOfLock(lock()));
  assert.deepEqual(listOfLock(JSON.stringify(JSON.parse(lock()), null, 2).replace(/\n/g, '\r\n')), listOfLock(JSON.stringify(JSON.parse(lock()), null, 2)));
  assert.doesNotMatch(JSON.stringify(listOfLock(lock())), /timestamp|serialNumber/);
  assert.throws(() => listOfLock('{"lockfileVersion":1,"dependencies":{}}'), /lockfileVersion/);
  assert.throws(() => listOfLock('{"lockfileVersion":3,"packages":{}}'), /no package/);
});

test('--check: 0 up to date, 1 out of date or absent, 2 no lock file', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dependency-lists-'));
  const run = (...args) => spawnSync(process.execPath, [SCRIPT, '--root', root, ...args], { encoding: 'utf8', timeout: 30_000 });
  assert.equal(run('--check').status, 2);
  for (const d of ['site', 'desktop']) { fs.mkdirSync(path.join(root, d)); fs.writeFileSync(path.join(root, d, 'package-lock.json'), lock()); }
  assert.equal(run('--check').status, 1);
  assert.equal(run().status, 0);
  assert.equal(run('--check').status, 0);
  fs.writeFileSync(path.join(root, 'site', 'package-lock.json'), lock({ 'node_modules/e': at('e', '1.0.0') }));
  const stale = run('--check');
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /docs\/records\/dependencies\/site\.cdx\.json.*node scripts\/dependency-lists\.mjs/s);
  assert.doesNotMatch(stale.stderr, /desktop\.cdx/);
});

test('the two lists of this repository are up to date: when this fails, run node scripts/dependency-lists.mjs and look at the licences again', () => {
  const r = spawnSync(process.execPath, [SCRIPT, '--check'], { encoding: 'utf8', timeout: 30_000 });
  assert.equal(r.status, 0, r.stderr);
});
