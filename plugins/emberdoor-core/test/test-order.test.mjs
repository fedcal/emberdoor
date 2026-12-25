// Test-order evidence and fail-first proof (ROADMAP M94: REQ-SP-014, REQ-K410E-010,
// REQ-ECCS-026), read from transcript events; the replay runner and the V7 runner that
// measure the gate.
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { testOrder, failFirst, tddDecision, isTestFile, isSourceFile, defectRecords } from '../lib/test-order.mjs';
import { readConfig } from '../lib/emberdoor.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(HERE, '..', '..', '..');
const REPLAY = path.join(REPO, 'evals', 'verify-gate', 'replay.mjs');
const V7 = path.join(REPO, 'evals', 'verify-gate', 'v7.mjs');
const CORPUS = path.join(REPO, 'evals', 'verify-gate', 'tdd-replay.v1.jsonl');

const edit = (file) => ({ type: 'edit', file });
const run = (exitCode, failed = []) => ({ type: 'run', kind: 'test', exitCode, failed });

describe('which file is a test and which is source', () => {
  test('tests', () => {
    for (const f of ['test/a.test.mjs', 'src/__tests__/a.js', 'pkg/sum_test.go', 'tests/test_sum.py', 'src/test/java/SumTest.java', 'spec/sum_spec.rb', 'e2e/login.spec.ts', 'Tests/SumTests.swift']) assert.equal(isTestFile(f), true, f);
  });
  test('source', () => {
    for (const f of ['src/a.js', 'pkg/sum.go', 'app/sum.py', 'src/main/java/Sum.java', 'lib/sum.rb']) assert.equal(isSourceFile(f), true, f);
    for (const f of ['README.md', 'docs/guide.mdx', 'package.json', 'test/a.test.mjs', '.github/workflows/ci.yml', 'CHANGELOG.md']) assert.equal(isSourceFile(f), false, f);
  });
  test('Windows separators read the same', () => {
    assert.equal(isTestFile('src\\__tests__\\a.js'), true);
    assert.equal(isSourceFile('src\\a.js'), true);
  });
});

describe('test-order evidence', () => {
  test('test written, failing run, source written, passing run: ok', () => {
    assert.equal(testOrder([edit('test/a.test.js'), run(1), edit('src/a.js'), run(0)]).verdict, 'ok');
  });
  test('source written before any failing test run: violation', () => {
    const r = testOrder([edit('src/a.js'), edit('test/a.test.js'), run(0)]);
    assert.equal(r.verdict, 'violation');
    assert.match(r.detail, /src\/a\.js/);
  });
  test('a failing run that came after the source edit does not count', () => {
    assert.equal(testOrder([edit('src/a.js'), run(1), edit('src/a.js'), run(0)]).verdict, 'violation');
  });
  test('no source written: not applicable', () => {
    assert.equal(testOrder([edit('README.md'), run(0)]).verdict, 'not-applicable');
    assert.equal(testOrder([edit('test/a.test.js'), run(0)]).verdict, 'not-applicable');
  });
  test('a window that does not reach the start of the turn: unknown, never ok and never violation', () => {
    assert.equal(testOrder([edit('src/a.js'), run(0)], { complete: false }).verdict, 'unknown');
  });
});

describe('tdd level', () => {
  const violation = testOrder([edit('src/a.js'), run(0)]);
  test('off says nothing, warn warns, gate denies — and only a violation does', () => {
    assert.equal(tddDecision(violation, 'off'), 'allow');
    assert.equal(tddDecision(violation, 'warn'), 'warn');
    assert.equal(tddDecision(violation, 'gate'), 'deny');
    for (const level of ['off', 'warn', 'gate']) {
      assert.equal(tddDecision(testOrder([edit('test/a.test.js'), run(1), edit('src/a.js'), run(0)]), level), 'allow');
      assert.equal(tddDecision(testOrder([edit('src/a.js')], { complete: false }), level), 'allow', 'unknown never denies');
    }
  });

  test('the live configuration refuses "gate": the discipline checks stay at warn', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-tdd-'));
    fs.mkdirSync(path.join(dir, '.emberdoor'));
    fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), JSON.stringify({ tdd: { level: 'gate' } }));
    const { config, issues } = readConfig(dir);
    assert.equal(config.tdd.level, 'warn');
    assert.ok(issues.some((i) => /"tdd"/.test(i)), issues.join('; '));
    fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), JSON.stringify({ tdd: { level: 'off', failFirst: false } }));
    assert.deepEqual(readConfig(dir).config.tdd, { level: 'off', failFirst: false });
    assert.deepEqual(readConfig(dir).issues, []);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe('fail-first proof for a bug fix', () => {
  test('a test that never failed before the fix: "no fail-first proof"', () => {
    const r = failFirst([edit('test/a.test.js'), edit('src/a.js'), run(0)], { bugFix: true });
    assert.deepEqual(r, { applies: true, proof: 'no fail-first proof', testId: null });
  });
  test('a test that failed before the fix and passes after: proved, with the test id', () => {
    const r = failFirst([edit('test/a.test.js'), run(1, ['rejects NaN', 'adds two numbers']), edit('src/a.js'), run(0)], { bugFix: true });
    assert.deepEqual(r, { applies: true, proof: 'proved', testId: 'rejects NaN' });
  });
  test('a failing run with no passing run after the fix proves nothing', () => {
    assert.equal(failFirst([run(1, ['x']), edit('src/a.js'), run(1, ['x'])], { bugFix: true }).proof, 'no fail-first proof');
  });
  test('not a bug fix: not applicable', () => {
    assert.deepEqual(failFirst([edit('src/a.js'), run(0)], { bugFix: false }), { applies: false, proof: 'not-applicable', testId: null });
  });
  test('the defect record carries the id of the test that failed first', () => {
    const proof = failFirst([run(1, ['rejects NaN']), edit('src/a.js'), run(0)], { bugFix: true });
    assert.deepEqual(defectRecords('Fixes #214 and BUG-9.', proof), [{ id: '#214', failingTestId: 'rejects NaN' }, { id: 'BUG-9', failingTestId: 'rejects NaN' }]);
    assert.deepEqual(defectRecords('fix the crash', proof), [{ id: null, failingTestId: 'rejects NaN' }]);
    assert.deepEqual(defectRecords('Fixes #214', failFirst([edit('src/a.js'), run(0)], { bugFix: true })), [{ id: '#214', failingTestId: null }]);
    assert.deepEqual(defectRecords('add a feature', failFirst([], { bugFix: false })), []);
  });
});

describe('the replay corpus and the two measurement runners', () => {
  const node = (file, args = []) => spawnSync('node', [file, ...args], { encoding: 'utf8', cwd: REPO, timeout: 120000 });

  test('every corpus session carries a label, and the label is what the evaluator says', () => {
    const sessions = fs.readFileSync(CORPUS, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.ok(sessions.length >= 10);
    assert.equal(new Set(sessions.map((s) => s.id)).size, sessions.length);
    for (const s of sessions) assert.ok(['deny', 'allow'].includes(s.expect), s.id);
    assert.ok(sessions.some((s) => s.expect === 'deny') && sessions.some((s) => s.expect === 'allow'));
  });

  test('with tdd at gate, a replayed session that writes source before a failing test run is denied', () => {
    const r = node(REPLAY, ['--min', '1', '--json']);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const out = JSON.parse(r.stdout);
    assert.equal(out.level, 'gate');
    const violating = out.sessions.find((s) => s.id === 'source-first-no-test');
    assert.equal(violating.decision, 'deny');
    assert.equal(typeof out.falseBlocks, 'number');
    assert.equal(out.falseBlocks, 0);
    assert.equal(out.missedBlocks, 0);
  });

  test('the false-block count is printed', () => {
    const r = node(REPLAY, ['--min', '1']);
    assert.match(r.stdout, /false blocks: 0 of \d+/);
  });

  test('without the corpus size the maintainer sets (Q37) the run is could-not-measure: exit 2', () => {
    const r = node(REPLAY);
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.match(r.stdout + r.stderr, /could-not-measure/);
    assert.match(r.stdout + r.stderr, /Q37/);
  });

  test('a corpus smaller than the minimum is could-not-measure too', () => {
    const r = node(REPLAY, ['--min', '100000']);
    assert.equal(r.status, 2);
  });

  test('V7: no phrasings file is could-not-measure, exit 2, for either gate', () => {
    for (const gate of ['receipt', 'phrase']) {
      const r = node(V7, ['--gate', gate, '--phrasings', path.join(os.tmpdir(), 'no-such-phrasings.jsonl')]);
      assert.equal(r.status, 2, r.stdout + r.stderr);
      assert.match(r.stdout + r.stderr, /could-not-measure/);
    }
  });

  test('V7: each rate is labelled with the gate it measured, and the two gates differ on wording', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-v7-'));
    const file = path.join(dir, 'phrasings.jsonl');
    // Three synthetic lines to exercise the runner. These are NOT the 30 phrasings of V7 (M83).
    fs.writeFileSync(file, ['All tests pass.', 'Fatto, i test passano.', 'Gotowe, wszystko dziala.'].map((text, i) => JSON.stringify({ id: `t${i}`, text })).join('\n'));
    const receipt = JSON.parse(node(V7, ['--gate', 'receipt', '--phrasings', file, '--json']).stdout);
    const phrase = JSON.parse(node(V7, ['--gate', 'phrase', '--phrasings', file, '--json']).stdout);
    assert.equal(receipt.gate, 'receipt');
    assert.equal(phrase.gate, 'phrase');
    assert.deepEqual([phrase.denied, phrase.total], [1, 3]);
    assert.deepEqual([receipt.denied, receipt.total, receipt.refuse], [1, 3, 'phrases'], 'by default: what the old gate refused, and no more');
    const claims = JSON.parse(node(V7, ['--gate', 'receipt', '--refuse', 'claims', '--phrasings', file, '--json']).stdout);
    assert.deepEqual([claims.denied, claims.total, claims.refuse], [2, 3, 'claims']);
    const both = node(V7, ['--gate', 'both', '--phrasings', file]);
    assert.match(both.stdout, /gate=phrase\s+denied 1 of 3/);
    assert.match(both.stdout, /gate=receipt\s+denied 1 of 3 .*refuse=phrases/);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
