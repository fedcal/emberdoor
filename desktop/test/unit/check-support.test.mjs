/** An Electron out of its support window, or a component missing from the notices, stops a release. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GOOD_FOR_DAYS, support } from '../../scripts/check-support.mjs';

const APP = fileURLToPath(new URL('../../', import.meta.url));
const DATA = { source: 'https://example.test/schedule.json', readOn: '2026-12-31', majors: { 43: { endOfLife: '2027-01-05' }, 45: { endOfLife: '2027-04-27' } } };
const at = (day) => Date.parse(`${day}T12:00:00Z`);
const exit = (version, day, data = DATA) => support(version, data, at(day)).exit;

test('supported until the day the schedule says, and out from that day, however old the reading', () => {
  assert.deepEqual([exit('43.1.0', '2027-01-04'), exit('43.1.0', '2027-01-05'), exit('43.1.0', '2030-01-01'), exit('40.0.0', '2027-01-01')], [0, 1, 1, 1]);
  assert.match(support('45.8.2', DATA, at('2027-01-09')).said, /until 2027-04-27 .*read on 2026-12-31/);
});

test('what cannot be learned is not a pass', () => {
  const late = new Date(at(DATA.readOn) + (GOOD_FOR_DAYS + 1) * 86_400_000).toISOString().slice(0, 10);
  assert.equal(exit('45.8.2', late), 2, 'an old reading');
  assert.equal(exit('46.0.0', '2027-01-09'), 2, 'a version the reading does not list');
  for (const data of [null, { ...DATA, source: undefined }, { ...DATA, readOn: 'yesterday' }, { ...DATA, readOn: '2027-06-01' }, { ...DATA, majors: undefined }]) assert.equal(exit('45.8.2', '2027-01-09', data), 2, JSON.stringify(data));
  assert.equal(exit(undefined, '2027-01-09'), 2);
});

test('the dates kept here name their source, and the release asks before it builds', async () => {
  const data = JSON.parse(await readFile(path.join(APP, 'scripts', 'data', 'electron-support.json'), 'utf8'));
  const { devDependencies } = JSON.parse(await readFile(path.join(APP, 'package.json'), 'utf8'));
  assert.match(data.source, /^https:\/\/releases\.electronjs\.org\//);
  assert.equal(support(devDependencies.electron, data, at(data.readOn)).exit, 0);
  const workflow = await readFile(path.join(APP, '..', '.github', 'workflows', 'desktop-release.yml'), 'utf8');
  assert.ok(workflow.indexOf('node scripts/check-support.mjs') > 0 && workflow.indexOf('node scripts/check-support.mjs') < workflow.indexOf('npm run package -- --distribute'));
});

test('a component taken out of the notices stops the check', { skip: process.platform === 'win32' && 'a link to a folder needs a right there' }, async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'emberdoor-notices-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  // The check reads one file of the repository beside desktop/, so the copy keeps that shape.
  const app = path.join(root, 'desktop');
  for (const name of ['package.json', 'package-lock.json', 'THIRD-PARTY-NOTICES.md', 'NOTICE', 'scripts', 'src', 'build']) await cp(path.join(APP, name), path.join(app, name), { recursive: true });
  await cp(path.join(APP, '..', 'scripts', 'lib', 'notices.mjs'), path.join(root, 'scripts', 'lib', 'notices.mjs'));
  await symlink(path.join(APP, 'node_modules'), path.join(app, 'node_modules'));
  const check = () => spawnSync(process.execPath, ['scripts/licences.mjs', '--check'], { cwd: app, encoding: 'utf8' });
  assert.equal(check().status, 0, check().stderr);
  const notices = await readFile(path.join(app, 'THIRD-PARTY-NOTICES.md'), 'utf8');
  await writeFile(path.join(app, 'THIRD-PARTY-NOTICES.md'), notices.replace(/^\| react-dom \|.*\n/m, ''));
  const { status, stderr } = check();
  assert.deepEqual([status, stderr.includes('THIRD-PARTY-NOTICES.md is out of date')], [1, true]);
});
