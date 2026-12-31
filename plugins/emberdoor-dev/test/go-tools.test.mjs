/** The checks of the Go pack that start go vet and golangci-lint (ROADMAP M104), on what they really printed. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';

import { cleanUp } from '../../emberdoor-core/test/stack-pack-helpers.mjs';
import { NO_STAND_IN, answerOf, readRecording, replay, withoutTools } from './review-pack-helpers.mjs';

after(cleanUp);
const RECORDED = readRecording('go');
const BAD = [
  ['medium', 'store/store.go:13', 'copylocks'], ['medium', 'store/store.go:13', 'printf'], ['medium', 'store/store.go:13', 'staticcheck'],
  ['medium', 'store/store.go:18', 'errcheck'], ['medium', 'store/store.go:19', 'staticcheck'],
];
const sorted = (findings) => [...findings].sort((a, b) => (a.slice(1).join() < b.slice(1).join() ? -1 : 1));

test('what go vet and golangci-lint report is found where they say', { skip: NO_STAND_IN }, () => {
  const r = replay('go', 'faulty');
  assert.deepEqual([r.item('vet').status, r.item('lint').status, r.unchanged], ['findings', 'findings', true]);
  assert.deepEqual(sorted(r.findings), BAD);
});

test('a configuration that rewrites the code and speaks of new problems only gives the same findings, and nothing is rewritten', { skip: NO_STAND_IN }, () => {
  assert.match(RECORDED.cases['only-new'].files['.golangci.yml'], /fix: true\n {2}new-from-rev: HEAD/);
  const r = replay('go', 'only-new');
  assert.deepEqual([sorted(r.findings), r.unchanged], [BAD, true]);
});

test('clean code is clean, and without a configuration the linter does not apply', { skip: NO_STAND_IN }, () => {
  const r = replay('go', 'clean');
  assert.deepEqual([r.item('vet').status, r.item('lint').status, r.unchanged], ['clean', 'clean', true]);
  assert.match(r.said, /go runs code of this project: go vet and golangci-lint read the code and do not run it/);
  assert.equal(replay('go', 'no-config').item('lint').status, 'not-applicable');
});

test('code that does not compile is a finding, and the package was not looked at', { skip: NO_STAND_IN }, () => {
  const r = replay('go', 'broken');
  assert.deepEqual(r.findings.map((f) => f.slice(0, 2)), [['high', 'open/open.go:3']]);
  assert.match(r.item('vet').why, /did not look at a package that does not compile/);
  assert.match(r.item('lint').why, /could not read the code: .*cannot use "a"/);
});

test('no file read, a module that is missing or no linter is could-not-measure, with the reason', { skip: NO_STAND_IN }, () => {
  const why = { 'no-file': [/no packages to vet/, /no go files to analyze/], 'missing-module': [/no required module provides package/, /could not import example\.test\/other/], 'no-linter': [null, /no linters enabled/] };
  for (const [name, reasons] of Object.entries(why)) {
    const r = replay('go', name);
    for (const [i, id] of ['vet', 'lint'].entries()) {
      if (!reasons[i]) continue;
      assert.equal(r.item(id).status, 'could-not-measure', `${name} ${id}`);
      assert.match(r.item(id).why, reasons[i], `${name} ${id}`);
    }
  }
});

test('an answer that does not add up is never clean', { skip: NO_STAND_IN }, () => {
  const cases = [
    ['go', { stdout: '' }, 'vet', /looked at no package/], ['go', { stdout: '{\n' }, 'vet', /cannot be read/],
    ['go', { stdout: '{\n"a": {"printf": {"error": "gave up"}}\n}\n' }, 'vet', /could not finish printf in a: gave up/],
    ['go', { stdout: '{\n"a": {"printf": [{"message": "x"}]}\n}\n' }, 'vet', /gives no place/],
    ['golangci-lint', (r) => ({ stdout: r.stdout.replace('0 issues.', '3 issues:') }), 'lint', /counted 3 and 0 could be read/],
    ['golangci-lint', (r) => ({ stdout: r.stdout.replace('0 issues.', '') }), 'lint', /could not do its work/],
    ['golangci-lint', { code: 1 }, 'lint', /named none/], ['golangci-lint', { code: 4 }, 'lint', /exit 4/],
  ];
  for (const [tool, change, id, why] of cases) {
    const doc = structuredClone(RECORDED);
    const run = doc.cases.clean.runs.find((r) => r.tool === tool && r.args[0] !== 'env');
    Object.assign(run, typeof change === 'function' ? change(run) : change);
    const { status, why: said } = replay('go', 'clean', doc).item(id);
    assert.equal(status, 'could-not-measure', String(why));
    assert.match(said, why);
  }
  const doc = structuredClone(RECORDED);
  doc.cases.clean.runs.find((r) => r.args[0] === 'env').stdout = '-mod=mod -trimpath\n';
  assert.match(replay('go', 'clean', doc).item('vet').why, /not started: GOFLAGS holds -mod=mod/);
});

test('the configurations golangci-lint must not start with', () => {
  const at = (text, name = '.golangci.yml') => String(answerOf('go/tools.mjs', ['lint'], { [name]: text, 'a.go': 'package a\n', 'b/b.go': 'package b\n' }, '.', { PATH: '' }));
  const excluded = (paths) => `linters:\n  exclusions:\n    paths:\n${paths.map((p) => `      - ${p}\n`).join('')}`;
  assert.match(at('output:\n  formats:\n    html:\n      path: report.html\n'), /not started: .*sets output\.formats/);
  for (const paths of [['.'], ['b/b', '.*'], ["'\\.go$'"]]) assert.match(at(excluded(paths)), /leaves out every Go file/, String(paths));
  for (const text of ['.*', "'.*'", '"."', '^.*$']) assert.match(at(`linters:\n  exclusions:\n    rules:\n      - path: a\n        text: ${text}\n`), /hides every text/, text);
  for (const text of ['linters: { exclusions: { paths: ["."] } }\n', 'linters: &a\n  default: all\n', '<<: *a\n', excluded(['"\\x2e"']), excluded(["'('"])]) assert.match(at(text), /cannot be read here|a form this check does not read|a pattern this check does not read/, text);
  assert.match(at('version = "2"\n', '.golangci.toml'), /only a configuration in YAML is/);
  for (const text of ['version: "2"\n', excluded(['b/b']), 'output:\n  show-stats: false\n', 'linters:\n  exclusions:\n    rules:\n      - path: _test\n        text: "Magic number: 9"\n']) assert.match(at(text), /golangci-lint is not on PATH/, text);
});

test('without the tools the answer is could-not-measure, not clean', () => {
  const r = withoutTools('go', 'clean');
  assert.match(r.item('vet').why, /go is not on PATH/);
  assert.match(r.item('lint').why, /golangci-lint is not on PATH/);
});
