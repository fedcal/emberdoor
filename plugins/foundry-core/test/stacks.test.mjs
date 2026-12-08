// Deterministic stack detection as data (ROADMAP M94, REQ-ECCA-005, REQ-ECCS-011):
// data/stacks.json supplies the verify commands, classifies what a shell line ran, and
// `foundry doctor` says so when no stack is recognised.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { ensureDirs } from '../lib/foundry.mjs';
import { loadStacks, detectStacks, verifyProfile, commandEvents, parseTestCounts, failedTestIds, verifyProfileCheck, KINDS } from '../lib/stacks.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(HERE, '..', 'bin', 'foundry.mjs');
const PROJECTS = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'stacks', 'projects.json'), 'utf8'));
const data = loadStacks();
const tmp = [];
after(() => { for (const d of tmp) fs.rmSync(d, { recursive: true, force: true }); });

function project(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-stack-'));
  tmp.push(dir);
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content);
  }
  return dir;
}

describe('data/stacks.json', () => {
  test('every stack has an id, markers and at least one recognised command', () => {
    assert.ok(data.stacks.length >= 12);
    const ids = new Set();
    for (const s of data.stacks) {
      assert.match(s.id, /^[a-z][a-z0-9-]*$/);
      assert.ok(!ids.has(s.id), `duplicate stack id ${s.id}`);
      ids.add(s.id);
      assert.ok(Array.isArray(s.markers) && s.markers.length, `${s.id} has no markers`);
      assert.ok(Object.keys(s.recognise).every((k) => KINDS.includes(k)), `${s.id} recognises an unknown kind`);
      assert.ok(Object.values(s.recognise).flat().length, `${s.id} recognises nothing`);
    }
  });

  test('the runners the old gate named as out of reach are data now', () => {
    for (const [line, kind] of [['bazel test //...', 'test'], ['tox', 'test'], ['tox -e py312', 'test'], ['bundle exec rspec', 'test'], ['rspec spec/a_spec.rb', 'test'], ['swift test', 'test']]) {
      assert.deepEqual(commandEvents(line, { data }).filter((e) => e.type === 'verify').map((e) => e.kind), [kind], line);
    }
  });
});

describe('a fixture project per stack yields its verify commands from data', () => {
  for (const [id, { files, expect }] of Object.entries(PROJECTS)) {
    test(id, () => {
      const dir = project(files);
      const profile = verifyProfile(dir, {}, data);
      assert.equal(profile.status, 'detected');
      for (const [kind, commands] of Object.entries(expect)) assert.deepEqual(profile.commands[kind], commands, `${id}: ${kind}`);
      // What the profile proposes, the classifier must recognise as that kind.
      for (const [kind, commands] of Object.entries(expect)) {
        for (const c of commands) assert.deepEqual(commandEvents(c, { data }).map((e) => e.kind), [kind], `${id}: "${c}" is not classified as ${kind}`);
      }
    });
  }

  test('every stack in the data has a fixture project', () => {
    const detected = new Set(Object.values(PROJECTS).flatMap(({ files }) => detectStacks(project(files), data).map((s) => s.id)));
    assert.deepEqual(data.stacks.map((s) => s.id).filter((id) => !detected.has(id)), []);
  });

  test('a kind the project does not define is absent, never guessed', () => {
    const dir = project({ 'package.json': JSON.stringify({ scripts: { build: 'tsc' } }) });
    const profile = verifyProfile(dir, {}, data);
    assert.deepEqual(profile.commands.test, []);
    assert.deepEqual(profile.commands.build, ['npm run build']);
  });

  test('verify.profiles corrects the detection by hand and is reported as configured', () => {
    const dir = project({ 'README.md': '# nothing here\n' });
    const profile = verifyProfile(dir, { verify: { profiles: { test: ['./ci.sh --unit'] } } }, data);
    assert.equal(profile.status, 'configured');
    assert.deepEqual(profile.commands.test, ['./ci.sh --unit']);
    const events = commandEvents('./ci.sh --unit', { data, profiles: profile.commands });
    assert.deepEqual(events.map((e) => [e.type, e.kind, e.runner]), [['verify', 'test', null]]);
  });
});

describe('commandEvents: what a shell line ran, in order', () => {
  const kinds = (line, ctx = {}) => commandEvents(line, { data, ...ctx }).map((e) => (e.type === 'verify' ? e.kind : 'write'));

  test('test, build, lint and typecheck commands are told apart', () => {
    assert.deepEqual(kinds('npm test'), ['test']);
    assert.deepEqual(kinds('npm run lint'), ['lint']);
    assert.deepEqual(kinds('npm run build'), ['build']);
    assert.deepEqual(kinds('npx tsc --noEmit'), ['typecheck']);
    assert.deepEqual(kinds('node --test "plugins/*/test/*.test.mjs"'), ['test']);
    assert.deepEqual(kinds('mvn -q clean verify'), ['test']);
    assert.deepEqual(kinds('python3 -m pytest -q tests/'), ['test']);
    assert.deepEqual(kinds('CI=1 pnpm test -- --run'), ['test']);
    assert.deepEqual(kinds('./gradlew test'), ['test']);
    assert.deepEqual(kinds('cd app && go test ./...'), ['test']);
    assert.deepEqual(kinds('npm run test:unit'), ['test']);
  });

  test('a command that only mentions a runner runs nothing', () => {
    for (const line of ['echo "npm test is green"', 'git commit -m "npm test green"', 'grep -rn "cargo test" docs', 'cat package.json', 'ls -la']) {
      assert.deepEqual(kinds(line), [], line);
    }
  });

  test('a write and a verification on one line keep their order', () => {
    assert.deepEqual(kinds("sed -i 's/a/b/' src/a.js && npm test"), ['write', 'test']);
    assert.deepEqual(kinds('npm test && echo done > src/marker.js'), ['test', 'write']);
    assert.deepEqual(kinds('npm test > /dev/null 2>&1'), ['test'], 'a redirection to a device is not an edit');
    assert.deepEqual(kinds('npm test 2>&1 | tee test.log'), ['test'], 'the log of its own pipeline is output, not an edit');
  });

  test('a verify command names its runner when the data knows it', () => {
    assert.equal(commandEvents('node --test', { data })[0].runner, 'node-test');
    assert.equal(commandEvents('python -m pytest', { data })[0].runner, 'pytest');
  });
});

describe('test counts are parsed for a known runner and null otherwise', () => {
  test('node:test', () => {
    assert.deepEqual(parseTestCounts('node-test', '# tests 14\n# pass 12\n# fail 1\n# skipped 1\n', data), { passed: 12, failed: 1, skipped: 1 });
    assert.deepEqual(failedTestIds('node-test', 'not ok 3 - adds two numbers\n  ---\nnot ok 9 - rejects NaN\n', data), ['adds two numbers', 'rejects NaN']);
  });
  test('pytest', () => {
    assert.deepEqual(parseTestCounts('pytest', '==== 3 passed, 1 failed, 2 skipped in 0.12s ====', data), { passed: 3, failed: 1, skipped: 2 });
    assert.deepEqual(failedTestIds('pytest', 'FAILED tests/test_sum.py::test_adds - assert 3 == 4\n', data), ['tests/test_sum.py::test_adds']);
  });
  test('go', () => {
    assert.deepEqual(failedTestIds('go-test', '--- FAIL: TestSum (0.00s)\n', data), ['TestSum']);
  });
  test('an unknown runner, or output the pattern does not match, is null', () => {
    assert.equal(parseTestCounts(null, '# pass 12', data), null);
    assert.equal(parseTestCounts('no-such-runner', '# pass 12', data), null);
    assert.equal(parseTestCounts('node-test', 'no summary here', data), null);
    assert.deepEqual(failedTestIds(null, 'not ok 1 - x', data), []);
  });
});

describe('foundry doctor: verify profile', () => {
  const run = (dir) => spawnSync('node', [CLI, 'doctor'], { cwd: dir, encoding: 'utf8', timeout: 60000, env: { ...process.env, FOUNDRY_PROJECT_DIR: dir, CLAUDE_PROJECT_DIR: '' } });

  test('the check is could-not-measure when no stack is recognised', () => {
    const dir = project({ 'notes.txt': 'no manifest here\n' });
    const check = verifyProfileCheck(dir, {});
    assert.equal(check.status, 'cnm');
    assert.match(check.label, /^verify profile: not detected/);
  });

  test('the check is ok and names the commands when a stack is detected', () => {
    const check = verifyProfileCheck(project(PROJECTS.go.files), {});
    assert.equal(check.status, 'ok');
    assert.match(check.label, /^verify profile: go/);
    assert.match(check.detail, /go test \.\/\.\.\./);
  });

  test('a detected stack with no test command is could-not-measure too: "done" could not be verified', () => {
    const check = verifyProfileCheck(project({ 'package.json': '{"scripts":{}}' }), {});
    assert.equal(check.status, 'cnm');
    assert.match(check.label, /no test command/);
  });

  test('an initialised project with no recognised stack: doctor prints the line and exits 2, not 0', () => {
    const dir = project({ 'notes.txt': 'no manifest here\n' });
    spawnSync('git', ['init', '-q'], { cwd: dir });
    const init = spawnSync('node', [CLI, 'init'], { cwd: dir, encoding: 'utf8', env: { ...process.env, FOUNDRY_PROJECT_DIR: dir, CLAUDE_PROJECT_DIR: '' } });
    assert.equal(init.status, 0, init.stderr);
    const r = run(dir);
    assert.match(r.stdout, /CNM\s+verify profile: not detected/);
    assert.notEqual(r.status, 0, 'a profile that could not be detected must never read as clean');
    if (!/ FAIL /.test(r.stdout)) assert.equal(r.status, 2, r.stdout);
  });

  test('the same project with a stack: the line is ok', () => {
    const dir = project(PROJECTS.rust.files);
    ensureDirs(dir);
    const r = run(dir);
    assert.match(r.stdout, /ok\s+verify profile: rust/);
  });
});
