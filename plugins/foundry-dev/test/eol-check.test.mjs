/** eol-check.mjs (ROADMAP M44): is a declared version still supported, and until when? No network. */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { PLUGIN, SCRIPT, SNAPSHOT, TODAY, sandbox } from './eol-helpers.mjs';
import { judge, loadLifecycle } from '../scripts/lib/lifecycle.mjs';
import { runCheck, checkResultProblems } from '../../foundry-core/lib/checks.mjs';

const box = sandbox();
after(box.done);
const { check, cli, project, snapshot, standard } = box;
const pyproject = (v) => ({ 'pyproject.toml': `[project]\nname = "x"\nrequires-python = "${v}"\n` });
const nvmrc = (v) => ({ '.nvmrc': `${v}\n` });
const withProducts = (change) => { const d = structuredClone(SNAPSHOT); change(d.products, d); return snapshot(d); };

describe('the exit boxes of M44', () => {
  test('requires-python >=3.10 is reported as end of life, with its date, source and lowest version', () => {
    const r = check(pyproject('>=3.10'));
    assert.equal(r.code, 1, r.all);
    const [v] = r.of('python');
    assert.equal(v.status, 'ended');
    assert.equal(v.end, '2026-10-01');
    assert.equal(v.judged, '3.10');
    assert.match(v.why, /lowest version/);
    assert.equal(v.source, 'https://vendor.example/support');
    assert.equal(v.retrieved, '2026-12-20');
  });
  test('the same fixture is end of life with the table that ships', () => {
    // The day comes from the table, not from TODAY: every monthly refresh moves it, and a day before it is refused.
    const read = loadLifecycle().data.products.python.retrieved;
    const r = cli('--root', project(pyproject('>=3.10')), '--on', read);
    assert.equal(r.code, 1, r.all);
    assert.match(r.out, /ENDED.*Python.*3\.10/);
    assert.match(r.out, /2026-10-01/);
  });
  test('a missing snapshot exits 2 and says why', () => {
    const r = cli('--root', project(pyproject('>=3.12')), '--snapshot', path.join(box.make(), 'none.json'), '--on', TODAY);
    assert.equal(r.code, 2);
    assert.match(r.all, /snapshot cannot be read/);
  });
  test('a snapshot that is not JSON, of another format, or with a bad date exits 2', () => {
    const bad = ['{', '[]', JSON.stringify({ ...SNAPSHOT, formatVersion: 2 }), JSON.stringify({ ...SNAPSHOT, products: {} })];
    const files = [...bad.map(snapshot), withProducts((p) => { p.node.lines[1].end = 'soon'; }), withProducts((p) => { p.node.retrieved = '2026-02-31'; })];
    for (const f of files) {
      const r = cli('--root', project(nvmrc('24')), '--snapshot', f, '--on', TODAY);
      assert.equal(r.code, 2, r.all);
      assert.match(r.all, /snapshot/);
    }
  });
});

describe('verdicts', () => {
  test('a supported version exits 0 with its date', () => {
    const r = check(nvmrc('24'));
    assert.equal(r.code, 0, r.all);
    assert.equal(r.of('node')[0].status, 'supported');
    assert.equal(r.of('node')[0].end, '2028-04-30');
  });
  test('"ends soon" starts at the horizon, exits 0 and names it', () => {
    const r = check(nvmrc('22'));
    assert.equal(r.code, 0);
    assert.equal(r.of('node')[0].status, 'ends-soon');
    assert.equal(r.json.soonDays, 180);
    assert.equal(check(nvmrc('22'), '--soon', '126').of('node')[0].status, 'supported');
    assert.equal(check(nvmrc('22'), '--soon', '127').of('node')[0].status, 'ends-soon');
  });
  test('the last supported day is still supported, the next is not', () => {
    const on = (d) => cli('--root', project(nvmrc('22')), '--snapshot', withProducts((p) => { p.node.expires = '2027-06-01'; }), '--on', d).code;
    assert.equal(on('2027-04-30'), 0);
    assert.equal(on('2027-05-01'), 1);
  });
  test('an end published as a month: before it supported, during it unknown, after it ended', () => {
    const snap = withProducts((p) => { p.python.expires = '2028-01-01'; });
    const on = (d) => cli('--root', project(pyproject('>=3.11')), '--snapshot', snap, '--on', d);
    assert.equal(on('2027-09-30').code, 0);
    assert.equal(on('2027-10-15').code, 2);
    assert.match(on('2027-10-15').out, /October 2027 and the vendor names no day/);
    assert.equal(on('2027-11-01').code, 1);
  });
  test('"at least until" is supported before the date and unknown after it, never ended', () => {
    const snap = withProducts((p) => { p.java.expires = '2029-12-31'; });
    const on = (d) => cli('--root', project({ '.java-version': '17\n' }), '--snapshot', snap, '--on', d);
    assert.equal(on('2028-12-31').code, 0);
    assert.match(on('2028-12-31').out, /at least 2029-01/);
    assert.equal(on('2029-02-01').code, 2);
  });
  test('a vendor that publishes no end date is reported as such', () => {
    const r = check({ 'go.mod': 'module x\n\ngo 1.26.0\n' });
    assert.equal(r.code, 0);
    assert.equal(r.of('go')[0].end, null);
    assert.match(r.of('go')[0].detail, /publishes no end date/);
  });
  test('a version the source says nothing about exits 2', () => {
    const r = check({ 'package.json': '{"engines":{"node":"24"},"dependencies":{"react":"^18.2.0"}}' });
    assert.equal(r.code, 2);
    assert.match(r.of('react')[0].detail, /no statement/);
  });
  test('a version newer than the table, and one only planned, exit 2', () => {
    assert.equal(check(nvmrc('30')).code, 2);
    assert.match(check(nvmrc('30')).of('node')[0].detail, /newer than 27/);
    assert.equal(check(nvmrc('27')).code, 2);
    assert.match(check(nvmrc('27')).of('node')[0].detail, /not released yet/);
  });
  test('an older version the source calls unsupported is ended, without an invented date', () => {
    const r = check({ 'go.mod': 'module x\ngo 1.19\n' });
    assert.equal(r.code, 1);
    assert.equal(r.of('go')[0].end, null);
  });
  test('an expired reading exits 2 for a supported version and keeps an end already passed', () => {
    const on = (v) => cli('--root', project(nvmrc(v)), '--snapshot', standard, '--on', '2027-03-21');
    assert.equal(on('24').code, 2);
    assert.match(on('24').out, /expired on 2027-03-20/);
    assert.equal(on('20').code, 1);
  });
  test('a date before the source was read exits 2', () => {
    assert.equal(cli('--root', project(nvmrc('24')), '--snapshot', standard, '--on', '2026-12-19').code, 2);
  });
  test('a store minimum: below it exits 1 with every minimum missed, above it 0', () => {
    const gradle = (n) => ({ 'app/build.gradle': `android { defaultConfig { targetSdk ${n} } }\n` });
    const low = check(gradle(34), '--only', 'androidTargetSdk');
    assert.equal(low.code, 1);
    assert.match(low.of('androidTargetSdk')[0].detail, /36 since 2026-08-31.*35 since 2026-08-31/);
    assert.equal(check(gradle(36), '--only', 'androidTargetSdk').code, 0);
  });
  test('an announced minimum ends the current one on its day', () => {
    const r = check({ '.xcode-version': '26.2\n' });
    assert.equal(r.code, 0);
    assert.equal(r.of('xcode')[0].status, 'ends-soon');
    assert.equal(r.of('xcode')[0].end, '2027-04-27');
  });
});

describe('declarations that cannot be judged exit 2', () => {
  test('an empty directory, and a missing one', () => {
    const r = check({});
    assert.equal(r.code, 2);
    assert.match(r.all, /no file that declares a version/);
    assert.equal(cli('--root', path.join(box.make(), 'nowhere'), '--snapshot', standard).code, 2);
  });
  test('a manifest that declares no version, named by product and file', () => {
    const r = check({ 'package.json': '{"name":"x"}' });
    assert.equal(r.code, 2);
    assert.match(r.of('node')[0].detail, /package\.json.*declares no/);
  });
  test('a range with no lower bound, an alias, and text that is no version', () => {
    for (const v of ['*', '<23', 'latest', 'x || 24', 'workspace:*']) {
      const r = check({ 'package.json': JSON.stringify({ engines: { node: v } }) });
      assert.equal(r.code, 2, v);
      assert.equal(r.of('node')[0].status, 'could-not-measure', v);
    }
    assert.equal(check(nvmrc('lts/*')).code, 2);
    assert.equal(check(nvmrc('lts/krypton')).code, 0);
    assert.equal(check(nvmrc('lts/iron')).code, 1);
  });
  test('2 wins over 1, and the finding is still printed', () => {
    const files = { ...nvmrc('20'), 'pyproject.toml': '[project]\ndynamic = ["requires-python"]\n' };
    const r = check(files);
    assert.equal(r.code, 2);
    assert.equal(r.of('node')[0].status, 'ended');
    assert.equal(check(files, '--only', 'node').code, 1);
  });
  test('--only a product nothing declares, or one the table does not know', () => {
    assert.equal(check(nvmrc('24'), '--only', 'node,python').code, 2);
    const r = check(nvmrc('24'), '--only', 'cobol');
    assert.equal(r.code, 2);
    assert.match(r.all, /cobol/);
  });
  test('bad arguments', () => {
    for (const a of [['--on', 'today'], ['--on', '2026-02-30'], ['--soon', '-1'], ['--soon', 'x'], ['--nope'], ['--query', 'node'], ['stray']]) {
      const r = cli('--snapshot', standard, ...a);
      assert.equal(r.code, 2, a.join(' '));
      assert.doesNotMatch(r.all, /at .*\.mjs:\d+/, 'no stack trace');
    }
  });
});

describe('a project is hostile input', () => {
  test('control characters and terminal codes never reach the output', () => {
    const r = cli('--root', project({ 'package.json': JSON.stringify({ engines: { node: '\u001b[2J\u202e20\n::error::x' } }) }), '--snapshot', standard, '--on', TODAY);
    assert.equal(r.code, 2);
    assert.doesNotMatch(r.out, /[\u001b\u202e]/);
    assert.doesNotMatch(r.out, /^::/m);
  });
  test('a file name with a line break cannot start a line of its own', { skip: process.platform === 'win32' }, () => {
    const r = cli('--root', project({ 'a\n::error::b/.nvmrc': '20' }), '--snapshot', standard, '--on', TODAY);
    assert.equal(r.code, 1);
    assert.doesNotMatch(r.out, /^::/m);
  });
  test('a symbolic link is not followed, and that is said', { skip: process.platform === 'win32' }, () => {
    const outside = path.join(box.make(), 'secret');
    fs.writeFileSync(outside, '24');
    const root = project({ 'readme.txt': '' });
    fs.symlinkSync(outside, path.join(root, '.nvmrc'));
    const r = cli('--root', root, '--snapshot', standard, '--on', TODAY);
    assert.equal(r.code, 2);
    assert.match(r.out, /symbolic link/);
  });
  test('a named pipe does not hang the check', { skip: process.platform === 'win32' }, () => {
    const root = project({ 'readme.txt': '' });
    assert.equal(spawnSync('mkfifo', [path.join(root, '.nvmrc')]).status, 0);
    const r = cli('--root', root, '--snapshot', standard, '--on', TODAY);
    assert.equal(r.code, 2);
    assert.match(r.out, /not a regular file/);
  });
  test('a file over the size limit, one that is not UTF-8, and one with NUL bytes', () => {
    for (const body of [Buffer.concat([Buffer.from('24\n'), Buffer.alloc(9 * 1024 * 1024, 0x20)]), Buffer.concat([Buffer.from('24 # '), Buffer.from([0xff])]), Buffer.from('24 # \u0000')]) {
      const r = check({ '.nvmrc': body });
      assert.equal(r.code, 2);
      assert.equal(r.of('node')[0].status, 'could-not-measure');
    }
  });
  test('names from Object.prototype are data', () => {
    const r = check({ 'package.json': '{"__proto__":{"engines":{"node":"24"}},"constructor":1}' });
    assert.equal(r.code, 2);
    for (const id of ['__proto__', 'constructor', 'toString']) assert.equal(cli('--query', id, '1', '--snapshot', standard, '--on', TODAY).code, 2, id);
  });
  test('long and nested input is judged in linear time', () => {
    const started = Date.now();
    const n = 200_000;
    check({ 'package.json': JSON.stringify({ engines: { node: `>=${'1'.repeat(n)}` } }) });
    check({ 'package.json': '['.repeat(n) });
    check({ 'pom.xml': '<a>'.repeat(n) });
    check({ 'build.gradle': `/*${'*'.repeat(n)} id("${'a'.repeat(n)}` });
    check({ 'pyproject.toml': `[project]\nrequires-python = "${' '.repeat(n)}` });
    check({ Dockerfile: `FROM ${'node:'.repeat(n)}\n` });
    check({ 'pubspec.yaml': `environment:\n${' '.repeat(n)}sdk` });
    check({ 'app.xcodeproj/project.pbxproj': 'IPHONEOS_DEPLOYMENT_TARGET = '.repeat(20_000) });
    assert.ok(Date.now() - started < 15_000, `${Date.now() - started} ms`);
  });
  test('markup nested without end costs its own file only', () => {
    const n = 50_000;
    const r = check({ ...nvmrc('20'), 'pom.xml': `<project>${'<a>'.repeat(n)}${'</a>'.repeat(n)}</project>` });
    assert.equal(r.code, 2);
    assert.equal(r.of('node')[0].status, 'ended');
    assert.match(r.of('java')[0].detail, /not markup it can read/);
  });
  test('installed packages and build output are not the project', () => {
    const r = check({ ...nvmrc('24'), 'node_modules/x/package.json': '{"engines":{"node":"20"}}', 'dist/.nvmrc': '20' });
    assert.equal(r.code, 0, r.all);
  });
  test('a tree too deep to read whole is not reported as clean', () => {
    const r = check({ ...nvmrc('24'), [`${'d/'.repeat(14)}.nvmrc`]: '20' });
    assert.equal(r.code, 2);
    assert.match(r.all, /deeper than/);
  });
  test('--exclude leaves a directory out', () => {
    const files = { ...nvmrc('24'), 'test/fixtures/.nvmrc': '20' };
    assert.equal(check(files).code, 1);
    assert.equal(check(files, '--exclude', 'test/fixtures').code, 0);
  });
});

describe('asked by another check', () => {
  test('--query answers one version, with the same exit codes', () => {
    const ask = (...a) => cli('--query', ...a, '--snapshot', standard, '--on', TODAY);
    assert.equal(ask('node', '24').code, 0);
    assert.equal(ask('node', '20').code, 1);
    assert.equal(ask('python', '>=3.10').code, 1);
    assert.equal(ask('react', '18').code, 2);
    assert.equal(ask('cobol', '1').code, 2);
    assert.equal(ask('springCloud', 'Hoxton.SR12').code, 1);
    const j = JSON.parse(ask('python', '3.12', '--json').out);
    assert.equal(j.results[0].end, '2028-10');
    assert.equal(j.exitCode, 0);
  });
  test('a name every object has is not a product', () => {
    for (const id of ['__proto__', 'constructor']) assert.match(judge(SNAPSHOT, id, [1], { today: TODAY }).detail, /does not cover|does not know|no entry/);
  });
  test('--list names every product with its source and the day it was read', () => {
    const r = cli('--list', '--snapshot', standard);
    assert.equal(r.code, 0);
    for (const id of Object.keys(SNAPSHOT.products)) assert.match(r.out, new RegExp(`^${id}\\b.*2026-12-20.*https://`, 'm'));
  });
  test('the kernel runner maps it to check-result.v1: pass, fail, could-not-measure', async () => {
    const run = (files) => runCheck({ plugin: 'foundry-dev', checkId: 'eol', target: 'scripts/eol-check.mjs', args: ['--json', '--on', TODAY, '--snapshot', standard] }, { pluginDir: PLUGIN, cwd: project(files) });
    for (const [files, status] of [[nvmrc('24'), 'pass'], [nvmrc('20'), 'fail'], [nvmrc('node'), 'could-not-measure']]) {
      const r = await run(files);
      assert.equal(r.status, status);
      assert.deepEqual(checkResultProblems(r), []);
    }
  });
  test('a clean result that rests on a Gradle script is a review, never a pass (ROADMAP 2.3)', async () => {
    const root = project({ 'build.gradle.kts': 'java { toolchain { languageVersion.set(JavaLanguageVersion.of(21)) } }\n' });
    const r = await runCheck({ plugin: 'foundry-dev', checkId: 'eol', target: 'scripts/eol-check.mjs', args: ['--json', '--on', TODAY, '--snapshot', standard] }, { pluginDir: PLUGIN, cwd: root });
    assert.equal(r.status, 'review');
  });
  test('a failure inside the check exits 2, not 1', () => {
    const r = spawnSync(process.execPath, ['--import', `data:text/javascript,${encodeURIComponent('JSON.parse = () => { throw new TypeError("boom"); };')}`, SCRIPT, '--list'], { encoding: 'utf8' });
    assert.equal(r.status, 2);
  });
});
