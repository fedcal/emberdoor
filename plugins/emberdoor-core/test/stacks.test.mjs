// Deterministic stack detection as data (ROADMAP M94, REQ-ECCA-005, REQ-ECCS-011):
// data/stacks.json supplies the verify commands, classifies what a shell line ran, and
// `emberdoor doctor` says so when no stack is recognised.
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { readConfig } from '../lib/emberdoor.mjs';
import { loadStacks, stacksFor, projectChecks, detectStacks, verifyProfile, commandEvents, parseTestCounts, failedTestIds, verifyProfileCheck, KINDS } from '../lib/stacks.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(HERE, '..', 'bin', 'emberdoor.mjs');
const PROJECTS = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'stacks', 'projects.json'), 'utf8'));
const data = loadStacks();
const tmp = [];
after(() => { for (const d of tmp) fs.rmSync(d, { recursive: true, force: true }); });

function project(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-stack-'));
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

const ZORB = { id: 'zorb', markers: ['zorb.toml'], profile: { test: 'zorb verify --all', build: [{ cmd: 'zorb forge' }] }, recognise: { test: ['zorb verify'], lint: ['zorb tidy'] } };

describe('stack independence: an invented stack, declared by the project (#213)', () => {
  const cfg = { verify: { stacks: [ZORB] } };

  test('verify.stacks adds a stack without touching a plugin file', () => {
    const dir = project({ 'zorb.toml': 'name = "x"\n' });
    assert.equal(verifyProfile(dir, {}, data).status, 'not-detected', 'the shipped data knows nothing of it');
    const profile = verifyProfile(dir, cfg, data);
    assert.equal(profile.status, 'detected');
    assert.deepEqual(profile.stacks, ['zorb']);
    assert.deepEqual(profile.commands.test, ['zorb verify --all']);
    assert.deepEqual(profile.commands.build, ['zorb forge']);
  });

  test('its commands are classified by kind, and the ones it only proposes are recognised too', () => {
    const own = stacksFor(cfg, data);
    const kinds = (line) => commandEvents(line, { data: own }).map((e) => e.kind);
    assert.deepEqual(kinds('zorb verify --all'), ['test']);
    assert.deepEqual(kinds('zorb tidy'), ['lint']);
    assert.deepEqual(kinds('zorb forge'), ['build']);
    assert.deepEqual(kinds('zorb unknown-subcommand'), []);
    assert.deepEqual(commandEvents('zorb verify', { data }).length, 0, 'and the shipped data is not changed by it');
  });

  test('a declared stack with the id of a shipped one replaces it', () => {
    const own = stacksFor({ verify: { stacks: [{ id: 'go', markers: ['go.mod'], profile: { test: 'gotestsum ./...' }, recognise: { test: ['gotestsum'] } }] } }, data);
    assert.deepEqual(verifyProfile(project({ 'go.mod': 'module x\n' }), { verify: { stacks: own.stacks.slice(0, 1) } }, data).commands.test, ['gotestsum ./...']);
    assert.deepEqual(commandEvents('go test ./...', { data: own }).filter((e) => e.type === 'verify'), [], 'the shipped go patterns went with the shipped entry');
  });

  test('verify.profiles comes first, over a declared stack and over a shipped one', () => {
    const dir = project({ 'zorb.toml': '', 'go.mod': 'module x\n' });
    const profile = verifyProfile(dir, { verify: { stacks: [ZORB], profiles: { test: ['./prove.sh'] } } }, data);
    assert.deepEqual(profile.commands.test, ['./prove.sh']);
    assert.deepEqual(profile.configured, ['test']);
  });

  test('the configuration accepts a declared stack and refuses a malformed one', () => {
    const dir = project({});
    fs.mkdirSync(path.join(dir, '.emberdoor'));
    const write = (verify) => fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), JSON.stringify({ verify }));
    write({ stacks: [ZORB] });
    assert.deepEqual(readConfig(dir).issues, []);
    assert.equal(readConfig(dir).config.verify.stacks[0].id, 'zorb');
    for (const bad of [{ id: 'Zorb', markers: ['z'] }, { id: 'zorb' }, { id: 'zorb', markers: [] }, { id: 'zorb', markers: ['z'], recognise: { smoke: ['zorb smoke'] } }, 'zorb']) {
      write({ stacks: [bad] });
      assert.ok(readConfig(dir).issues.some((i) => /"verify"/.test(i)), JSON.stringify(bad));
      assert.deepEqual(readConfig(dir).config.verify.stacks, []);
    }
  });
});

describe('the stack-neutral rule: no known stack, nothing declared (#213)', () => {
  const WORKFLOW = [
    'name: ci', 'on: [push]', 'jobs:', '  check:', '    runs-on: ubuntu-latest', '    defaults:', '      run:', '        working-directory: .', '    steps:',
    '      - uses: actions/checkout@v4', '      - run: ./quux install-deps', '      - name: Prove', '        run: ./quux glorp --strict',
    '      - name: Many', '        run: |', '          # a comment is not a step', '          echo "starting"', '          cd tools && ./quux tidy', '          ./quux spec-run', '      - run: quux --version',
    '      - run: ./deploy.sh ${{ secrets.TOKEN }}', '',
  ].join('\n');

  test('the commands the CI runs are the checks the project defines; set-up is not', () => {
    const checks = projectChecks(project({ '.github/workflows/ci.yml': WORKFLOW }), data);
    assert.deepEqual(checks.map((c) => [c.kind, c.command]), [['check', 'quux glorp --strict'], ['lint', 'quux tidy'], ['test', 'quux spec-run']], 'installing is set-up, not a check (review finding N5)');
    assert.equal(checks[0].source, '.github/workflows/ci.yml');
  });

  test('a GitLab pipeline is read the same way', () => {
    const checks = projectChecks(project({ '.gitlab-ci.yml': 'prove:\n  before_script:\n    - ./quux warm-up\n  script:\n    - echo go\n    - ./quux glorp\n  only:\n    - main\n' }), data);
    assert.deepEqual(checks.map((c) => c.command), ['quux glorp']);
  });

  test('the profile is "project-checks", and a session command is matched against them', () => {
    const dir = project({ '.github/workflows/ci.yml': WORKFLOW });
    const profile = verifyProfile(dir, {}, data);
    assert.equal(profile.status, 'project-checks');
    const kinds = (line) => commandEvents(line, { data, checks: profile.checks }).filter((e) => e.type === 'verify').map((e) => e.kind);
    assert.deepEqual(kinds('./quux glorp --strict'), ['check']);
    assert.deepEqual(kinds('./quux glorp'), [], 'fewer arguments than the CI step is another command');
    assert.deepEqual(kinds('./quux tidy --fix'), ['lint']);
    assert.deepEqual(kinds('echo ./quux glorp --strict'), []);
  });

  test('the rule is not consulted where a stack is known or a command is declared', () => {
    assert.deepEqual(verifyProfile(project({ '.github/workflows/ci.yml': WORKFLOW, 'go.mod': 'module x\n' }), {}, data).checks, []);
    assert.deepEqual(verifyProfile(project({ '.github/workflows/ci.yml': WORKFLOW }), { verify: { profiles: { test: ['./quux glorp'] } } }, data).checks, []);
  });

  test('with nothing at all the status is "not-detected"', () => {
    assert.equal(verifyProfile(project({ 'notes.txt': 'x\n' }), {}, data).status, 'not-detected');
  });
});

describe('emberdoor doctor: verify profile reports a state, it does not fail on an unknown stack (#213)', () => {
  const run = (dir) => spawnSync('node', [CLI, 'doctor'], { cwd: dir, encoding: 'utf8', timeout: 60000, env: { ...process.env, EMBERDOOR_PROJECT_DIR: dir, CLAUDE_PROJECT_DIR: '' } });
  const line = (r) => r.stdout.split('\n').find((l) => l.includes('verify profile')) ?? '';

  test('no stack, nothing declared, no CI: a note that says what the gate will do and how to declare a command', () => {
    const check = verifyProfileCheck(project({ 'notes.txt': 'no manifest here\n' }), {});
    assert.equal(check.status, 'note');
    assert.match(check.label, /^verify profile: not detected/);
    assert.match(check.label, /recorded as `completed`, never as `verified`; only a phrase such as "all tests pass" is refused/);
    assert.match(check.detail, /verify.*profiles/);
  });

  test('no stack but CI steps: ok, and the accepted checks are listed', () => {
    const check = verifyProfileCheck(project({ '.github/workflows/ci.yml': 'jobs:\n  a:\n    steps:\n      - run: ./quux glorp\n' }), {});
    assert.equal(check.status, 'ok');
    assert.match(check.label, /no known stack; accepts the 1 check/);
    assert.match(check.detail, /quux glorp/);
  });

  test('a detected stack: ok and its commands; a declared one is named as declared', () => {
    const go = verifyProfileCheck(project(PROJECTS.go.files), {});
    assert.equal(go.status, 'ok');
    assert.match(go.label, /^verify profile: go/);
    assert.match(go.detail, /go test \.\/\.\.\./);
    const declared = verifyProfileCheck(project({}), { verify: { profiles: { test: ['./prove.sh'] } } });
    assert.equal(declared.status, 'ok');
    assert.match(declared.detail, /\.\/prove\.sh \(verify\.profiles\)/);
    assert.equal(verifyProfileCheck(project({ 'zorb.toml': '' }), { verify: { stacks: [ZORB] } }).label, 'verify profile: zorb (test, build)');
  });

  test('a stack with no test command is a note, not a failure', () => {
    const check = verifyProfileCheck(project({ 'package.json': '{"scripts":{}}' }), {});
    assert.equal(check.status, 'note');
    assert.match(check.label, /no test command/);
  });

  test('a freshly initialised empty project: the line is printed and doctor does not exit 2 for it', () => {
    const dir = project({ 'notes.txt': 'no manifest here\n' });
    spawnSync('git', ['init', '-q'], { cwd: dir });
    const env = { ...process.env, EMBERDOOR_PROJECT_DIR: dir, CLAUDE_PROJECT_DIR: '' };
    assert.equal(spawnSync('node', [CLI, 'init'], { cwd: dir, encoding: 'utf8', env }).status, 0);
    const r = run(dir);
    assert.match(line(r), /note\s+verify profile: not detected/);
    assert.doesNotMatch(r.stdout, /CNM\s+verify profile/);
    assert.doesNotMatch(r.stdout, /FAIL\s+verify profile/);
  });

  test('this repository, which has no manifest at its root, gets an ok line from its CI steps', () => {
    const check = verifyProfileCheck(path.join(HERE, '..', '..', '..'), {});
    assert.equal(check.status, 'ok', check.label);
    assert.ok(verifyProfile(path.join(HERE, '..', '..', '..'), {}).checks.some((c) => c.command === 'node scripts/validate-assets.mjs'), 'the line shows only the first 8');
  });
});

describe('PowerShell writes are edits of the file they name (#214)', () => {
  const CORPUS = path.join(HERE, 'fixtures', 'shell-writes.jsonl');
  const rows = fs.readFileSync(CORPUS, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((r) => r.shell === 'powershell');
  const writes = (line) => commandEvents(line, { data }).filter((e) => e.type === 'write').map((e) => e.file);

  test('the M82 shell-write corpus has PowerShell forms to go by', () => {
    assert.ok(rows.filter((r) => r.label === 'judgeable').length >= 16);
  });

  for (const row of rows.filter((r) => r.label === 'judgeable')) {
    test(`${row.id} ${row.form}: the edit is of ${row.target}`, () => {
      assert.deepEqual(writes(row.command), [row.target]);
    });
  }

  test('a write whose path is a variable or an expression is an edit of a file not known, never of the content', () => {
    for (const id of ['sw-502', 'sw-503']) {
      const row = rows.find((r) => r.id === id);
      const got = writes(row.command);
      assert.ok(got.length <= 1, id);
      for (const f of got) assert.equal(f, null, `${id}: ${row.command}`);
    }
    assert.deepEqual(writes("Set-Content $target 'x'"), [null]);
    const known = rows.find((r) => r.id === 'sw-508'); // the content is a variable, the path is literal
    assert.deepEqual(writes(known.command), [known.target]);
  });

  test('more forms: options in any case, aliases, switches, a named file under a directory', () => {
    assert.deepEqual(writes("set-content -LITERALPATH src\\app.ps1 -value 'x' -NoNewline"), ['src/app.ps1']);
    assert.deepEqual(writes("Add-Content -Value 'x' -Path docs/notes.md"), ['docs/notes.md']);
    assert.deepEqual(writes("ac CHANGELOG.md '- fixed'"), ['CHANGELOG.md']);
    assert.deepEqual(writes("ni src/new.ts -ItemType File -Force"), ['src/new.ts']);
    assert.deepEqual(writes("New-Item -Path src -Name util.ts -ItemType File"), ['src/util.ts']);
    assert.deepEqual(writes("Get-Content a.txt | Out-File -FilePath out/b.txt -Encoding utf8"), ['out/b.txt']);
    assert.deepEqual(writes("Copy-Item -Path tpl/a.ts -Destination src/a.ts"), ['src/a.ts']);
    assert.deepEqual(writes("mi old.ts src/new.ts"), ['src/new.ts']);
    assert.deepEqual(writes("Clear-Content src/a.ts"), ['src/a.ts']);
    assert.deepEqual(writes("Set-Location src; Set-Content a.ts 'x'; Set-Location ..; Set-Content b.ts 'y'"), ['src/a.ts', 'b.ts']);
    assert.deepEqual(writes("Get-Content src/a.ts"), [], 'a read is not an edit');
  });
});
