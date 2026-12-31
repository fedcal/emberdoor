// ROADMAP M170: the Electron in use is inside its support window, or the check says it is not (1), or that it
// could not learn it (2). The policy read on 2026-12-31: the latest three stable majors are supported
// (https://www.electronjs.org/docs/latest/tutorial/electron-timelines).
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'scripts', 'check-support.mjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-electron-support-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const LIST = ['46.0.0-beta.1', '45.1.0', '45.0.0', '44.0.0', '43.2.1', '43.0.0', '42.0.0'].map((version) => ({ version }));

function run(electron, releases = JSON.stringify(LIST)) {
  const pkg = path.join(dir, 'package.json');
  const list = path.join(dir, 'releases.json');
  fs.writeFileSync(pkg, JSON.stringify({ devDependencies: electron === null ? {} : { electron } }));
  fs.writeFileSync(list, releases);
  return spawnSync(process.execPath, [SCRIPT, '--package', pkg, '--releases', list], { encoding: 'utf8', timeout: 60_000 });
}

test('one of the latest three stable majors is inside the window', () => {
  for (const version of ['45.0.0', '44.0.0', '43.0.0']) assert.equal(run(version).status, 0, version);
});

test('an older major exits 1 and names the supported ones; a beta does not move the window', () => {
  const r = run('42.0.0');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /42\.0\.0 is out of support: the supported majors are 45, 44, 43/);
});

test('a pre-release of a major with no stable release is not a supported version', () => {
  assert.equal(run('46.0.0-beta.1').status, 1);
});

test('what cannot be learnt exits 2, never 0', () => {
  for (const [electron, releases] of [
    ['45.0.0', 'not json'], ['45.0.0', '[]'], ['45.0.0', '{}'], ['^45.0.0', undefined], [null, undefined],
    ['47.0.0', undefined], // newer than every release listed: the list is stale
    ['45.0.0', JSON.stringify([{ version: '45.0.0' }])], // too few majors to know the window
  ]) assert.equal(run(electron, releases).status, 2, `${electron} ${releases}`);
  const gone = spawnSync(process.execPath, [SCRIPT, '--releases', path.join(dir, 'none.json')], { encoding: 'utf8' });
  assert.equal(gone.status, 2);
});
