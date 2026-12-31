// M154 · the results of unit tests in one form for every stack: REQ-DELIV-030.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { readJunit } from '../lib/junit.mjs';
import { READERS, evidenceOfTests } from '../lib/test-results.mjs';
import { loadKnownValues } from '../lib/data.mjs';
import { filesOf } from '../lib/result-files.mjs';
import { PLUGIN, cleanTemps, emberdoorJson, project, tenant } from './fixtures/project.mjs';
import { sha } from './fixtures/history.mjs';

after(cleanTemps);
const STACKS = ['maven', 'gradle', 'frontend'];
const textOf = (name) => fs.readFileSync(path.join(PLUGIN, 'test', 'fixtures', 'results', `${name}.xml`), 'utf8');
const BUILT = Date.UTC(2026, 11, 1, 8, 50);
const file = (text, more = {}) => ({ name: 'reports/a.xml', text, modifiedAt: BUILT + 1000, ...more });
const read = (files, more = {}) => evidenceOfTests(files, { kind: 'unit', commit: sha('two'), format: 'junit-xml', since: BUILT, ...more });
const suite = (inner, attributes = '') => `<testsuite name="s" ${attributes}>${inner}</testsuite>`;
const good = suite('<testcase name="a"/>', 'tests="1"');

describe('three stacks, one shape', () => {
  test('the same four tests give the same evidence from Maven, Gradle and a frontend runner', () => {
    const [maven, gradle, frontend] = STACKS.map((s) => read([file(textOf(s))]));
    for (const e of [maven, gradle, frontend]) {
      const { suites, ...counts } = e;
      assert.deepEqual(counts, { kind: 'unit', commit: sha('two'), status: 'fail', ran: 3, passed: 2, failed: 1, skipped: 1, problems: [] });
      assert.equal(suites.length, 1);
      assert.deepEqual(Object.keys(suites[0]), ['name', 'passed', 'failed', 'skipped']);
      assert.ok(suites[0].name);
    }
    assert.deepEqual(maven, gradle, 'the two builds of one language name the suite alike');
  });

  test('without the failing test each of them passes, and still says what was skipped', () => {
    for (const s of STACKS) {
      const text = textOf(s).replace(/<failure (?:type|message)=[\s\S]*?<\/failure>/, '').replace('failures="1"', 'failures="0"');
      const e = read([file(text)]);
      assert.deepEqual([e.status, e.ran, e.skipped], ['pass', 3, 1], s);
    }
  });

  test('nothing that a test printed, and no property of the machine, is in the evidence', () => {
    for (const s of STACKS) assert.doesNotMatch(JSON.stringify(read([file(textOf(s))])), /somebody|runner|printed by|java:41|home/, s);
  });
});

describe('what proves nothing is could-not-measure, and never a pass', () => {
  const cases = {
    'no result file': [],
    'an empty file': [file('')],
    'a file with no suite': [file('<html></html>')],
    'a suite with no test': [file(suite('', 'tests="0"'))],
    'a file with an empty root': [file('<testsuites/>')],
    'only skipped tests': [file(suite('<testcase name="a"><skipped/></testcase>', 'tests="1" skipped="1"'))],
    'a file that ends in the middle': [file(suite('<testcase name="a"/><testcase name="b"/>').slice(0, -8))],
    'a suite that announces more tests than it lists': [file(suite('<testcase name="a"/>', 'tests="9"'))],
    'a file that is older than the build': [file(good, { modifiedAt: BUILT - 1 })],
    'one good file and one that cannot be read': [file(good), file('<testsuite')],
    'one good file and one from another run': [file(good), file(good, { modifiedAt: BUILT - 60_000 })],
    'a document type': [file(`<!DOCTYPE testsuite [<!ENTITY x SYSTEM "file:///etc/passwd">]>${good}`)],
    'tags that do not match': [file('<testsuite name="s"><testcase name="a"></testsuite></testcase>')],
  };
  for (const [name, files] of Object.entries(cases)) {
    test(name, () => {
      const e = read(files);
      assert.equal(e.status, 'could-not-measure', JSON.stringify(e));
      assert.ok(e.problems.length > 0, 'and it says why');
    });
  }

  test('a format that no reader knows', () => assert.equal(read([file(good)], { format: 'constructor' }).status, 'could-not-measure'));
});

describe('red is red', () => {
  test('beside a file that cannot be read, and beside an old one', () => {
    const red = suite('<testcase name="a"><error/></testcase>', 'tests="1" errors="1"');
    assert.equal(read([file(red), file('<x')]).status, 'fail');
    assert.equal(read([file(red), file(good, { modifiedAt: 0 })]).status, 'fail');
  });

  test('a class whose set-up broke: a suite that announces an error and lists no test', () => {
    assert.deepEqual(readJunit(suite('', 'tests="3" errors="1"')).suites, [{ name: 's', passed: 0, failed: 1, skipped: 0 }]);
  });

  test('a test that was tried again: red when it failed in the end, green when it passed', () => {
    assert.equal(read([file(suite('<testcase name="a"><failure/><rerunFailure/></testcase>', 'tests="1"'))]).status, 'fail');
    assert.equal(read([file(suite('<testcase name="a"><flakyFailure/></testcase>', 'tests="1"'))]).status, 'pass');
  });
});

test('suites inside suites are counted once', () => {
  const nested = `<testsuites tests="2"><testsuite name="all" tests="2">${suite('<testcase name="a"/>', 'tests="1"')}${suite('<testcase name="b"/>', 'tests="1"')}</testsuite></testsuites>`;
  assert.deepEqual([read([file(nested)]).ran, read([file(nested)]).suites.length], [2, 2]);
});

test('every format that the delivery file may name is known here, or said to be missing', () => {
  const missing = loadKnownValues().resultFormats.filter((f) => !Object.hasOwn(READERS, f));
  assert.deepEqual(missing, ['trx'], 'the reader of trx comes with M160');
});

describe('emberdoor delivery results', () => {
  const FILES = { 'backend/target/surefire-reports/TEST-a.xml': good, 'frontend/reports/deep.xml': good };
  const withFiles = (files, edit) => {
    const root = project(tenant(edit));
    for (const [name, text] of Object.entries(files)) {
      const at = path.join(root, ...name.split('/'));
      fs.mkdirSync(path.dirname(at), { recursive: true });
      fs.writeFileSync(at, text);
    }
    return root;
  };

  test('reads what the delivery file names: every component has to leave a result', () => {
    const all = emberdoorJson(withFiles(FILES), ['results', 'unit', '--commit', sha('two')]);
    assert.deepEqual([all.status, all.data.evidence.ran, all.data.evidence.commit], [0, 2, sha('two')], all.all);
    const [first] = Object.entries(FILES);
    const one = emberdoorJson(withFiles(Object.fromEntries([first])), ['results', 'unit']);
    assert.deepEqual([one.status, one.data.verdict], [2, 'could-not-measure']);
    assert.match(one.data.evidence.problems[0].file, /frontend/);
  });

  test('a red test is exit 1, and a file from before the build is exit 2', () => {
    const red = withFiles({ ...FILES, 'frontend/reports/b.xml': suite('<testcase name="x"><failure/></testcase>') });
    assert.equal(emberdoorJson(red, ['results', 'unit']).status, 1);
    assert.equal(emberdoorJson(withFiles(FILES), ['results', 'unit', '--since', '2999-01-01T00:00:00Z']).status, 2);
  });

  test('the results of an environment and of the end-to-end tests, and a kind that the file does not name', () => {
    const root = withFiles({ 'functional/reports/f.xml': good, 'e2e/reports/e.xml': good });
    assert.equal(emberdoorJson(root, ['results', 'functional', '--environment', 'development']).status, 0);
    assert.equal(emberdoorJson(root, ['results', 'end-to-end']).status, 0);
    for (const args of [['results', 'nothing'], ['results', 'functional', '--environment', 'nowhere'], ['results', 'unit', '--commit', 'main'], ['results']]) {
      assert.equal(emberdoorJson(root, args).status, 2, args.join(' '));
    }
  });

  test('a glob finds files at any depth, and follows no link', (t) => {
    const root = withFiles({ 'a/x.xml': good, 'a/b/c/y.xml': good, 'a/b/z.txt': '' });
    assert.deepEqual(filesOf(root, 'a/**/*.xml').files, ['a/b/c/y.xml', 'a/x.xml']);
    assert.deepEqual(filesOf(root, 'a/?.xml').files, ['a/x.xml']);
    assert.deepEqual(filesOf(root, '**/y.xml').files, ['a/b/c/y.xml']);
    try { fs.symlinkSync(path.join(root, 'a'), path.join(root, 'link'), 'junction'); } catch { return t.skip('this account may not create links'); }
    assert.deepEqual(filesOf(root, 'link/*.xml').files, []);
    return undefined;
  });
});
