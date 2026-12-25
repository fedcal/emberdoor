// receipt.v1 (ROADMAP M94): one fixture per state, the cross-field rules the validator subset
// cannot express (lib/receipt.mjs receiptProblems), and the entry points that apply them.
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { validate, loadSchema } from '../lib/emberdoor.mjs';
import { RECEIPT_STATES, receiptProblems, linkRequirement, reportableAsDone } from '../lib/receipt.mjs';
import { contractProblems } from '../lib/contract-rules.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_DIR = path.join(HERE, '..', 'schemas');
const CLI = path.join(HERE, '..', 'bin', 'emberdoor.mjs');
const fixture = (state) => JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'receipts', `${state}.json`), 'utf8'));
const all = (doc) => {
  const loaded = loadSchema('receipt.v1', SCHEMA_DIR);
  return [...validate(loaded.schema, doc, { schemaDir: loaded.dir }), ...contractProblems('receipt.v1', doc)];
};

describe('receipt.v1: a fixture per state', () => {
  test('the states are completed, verified, partly, accepted, blocked and not-verified', () => {
    assert.deepEqual([...RECEIPT_STATES].sort(), ['accepted', 'blocked', 'completed', 'not-verified', 'partly', 'verified']);
  });

  for (const state of RECEIPT_STATES) {
    test(`${state}.json validates against the schema and the cross-field rules`, () => {
      const doc = fixture(state);
      assert.equal(doc.state, state);
      assert.deepEqual(all(doc), []);
    });
  }

  test('only a verified or accepted receipt may be reported as done', () => {
    assert.equal(reportableAsDone(fixture('verified')), true);
    assert.equal(reportableAsDone(fixture('accepted')), true);
    assert.equal(reportableAsDone(fixture('completed')), false);
    assert.equal(reportableAsDone(fixture('blocked')), false);
  });
});

describe('receipt.v1: what is rejected', () => {
  test('empty limitations while an acceptance criterion is unverified', () => {
    const doc = { ...fixture('accepted'), limitations: [] };
    const problems = all(doc);
    assert.ok(problems.some((p) => /limitations/.test(p) && /unverified/.test(p)), problems.join('; '));
  });

  test('`emberdoor validate` exits 1 on that receipt, through the same rule', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-receipt-'));
    const file = path.join(dir, 'receipt.json');
    fs.writeFileSync(file, JSON.stringify({ ...fixture('accepted'), limitations: [] }));
    const bad = spawnSync('node', [CLI, 'validate', 'receipt.v1', file], { cwd: dir, encoding: 'utf8' });
    assert.equal(bad.status, 1, bad.stdout + bad.stderr);
    assert.match(bad.stderr, /limitations/);
    fs.writeFileSync(file, JSON.stringify(fixture('accepted')));
    const good = spawnSync('node', [CLI, 'validate', 'receipt.v1', file], { cwd: dir, encoding: 'utf8' });
    assert.equal(good.status, 0, good.stdout + good.stderr);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const cases = [
    ['verified with no passing command after the last edit', (d) => ({ ...d, commands: [{ ...d.commands[0], startedAfterLastEdit: false }] }), /after the last edit/],
    ['verified on a command whose exit code is unknown', (d) => ({ ...d, commands: [{ ...d.commands[0], exitCode: null }] }), /after the last edit/],
    ['verified by a command of a kind the claim does not require', (d) => ({ ...d, commands: [{ ...d.commands[0], kind: 'lint' }] }), /after the last edit/],
    ['blocked without a reason', (d) => ({ ...d, state: 'blocked', reason: null }), /reason/],
    ['a reason on a receipt that is not blocked', (d) => ({ ...d, reason: 'left over' }), /reason/],
    ['accepted without acceptedBy', (d) => ({ ...d, state: 'accepted' }), /acceptedBy/],
    ['verified with an unmet acceptance criterion', (d) => ({ ...d, acceptance: { requirement: 'R-1', met: [], unmet: ['AC-1'], unverified: [] } }), /unmet/],
    ['test counts from a runner that was not recognised', (d) => ({ ...d, commands: [{ ...d.commands[0], runner: null }] }), /runner/],
    ['fail-first proved with no test id and no limitation saying so', (d) => ({ ...d, failFirst: { applies: true, proof: 'proved', testId: null }, limitations: [] }), /test id/],
  ];
  for (const [label, mutate, expected] of cases) {
    test(label, () => {
      const problems = all(mutate(fixture('verified')));
      assert.ok(problems.some((p) => expected.test(p)), `expected ${expected} in: ${problems.join('; ') || '(no problems)'}`);
    });
  }

  test('receiptProblems does not throw on a document that is not a receipt', () => {
    for (const doc of [null, 7, [], {}, { commands: 'x', acceptance: 3 }]) assert.ok(Array.isArray(receiptProblems(doc)));
  });
});

describe('receipt.v1: acceptance criteria from requirement.v1', () => {
  const requirement = {
    schema: 'requirement.v1', producedBy: 'requirements-analyst', id: 'REQ-1', kind: 'functional', title: 'Sum', priority: 'must',
    acceptanceCriteria: [{ given: 'a', when: 'b', then: 'c' }, { given: 'd', when: 'e', then: 'f' }, { given: 'g', when: 'h', then: 'i' }],
  };

  test('a criterion nobody judged is unverified, and that demands a limitation', () => {
    const linked = linkRequirement({ ...fixture('verified'), limitations: [] }, requirement, { met: ['AC-1'], unmet: [] });
    assert.deepEqual(linked.acceptance, { requirement: 'REQ-1', met: ['AC-1'], unmet: [], unverified: ['AC-2', 'AC-3'] });
    assert.ok(linked.limitations.some((l) => /AC-2/.test(l) && /AC-3/.test(l)), 'the unverified criteria are named in a limitation');
    assert.deepEqual(all(linked), []);
  });

  test('an unmet criterion takes a verified receipt back to completed', () => {
    const linked = linkRequirement(fixture('verified'), requirement, { met: ['AC-1', 'AC-3'], unmet: ['AC-2'] });
    assert.equal(linked.state, 'completed');
    assert.deepEqual(all(linked), []);
  });

  test('the input receipt is not mutated', () => {
    const before = fixture('verified');
    const copy = JSON.parse(JSON.stringify(before));
    linkRequirement(before, requirement, { met: [], unmet: [] });
    assert.deepEqual(before, copy);
  });
});

describe('receipt.v1: the acceptance block is attached, never assumed (#218)', () => {
  const requirement = { id: 'REQ-1', acceptanceCriteria: [{ given: 'a', when: 'b', then: 'c' }] };

  test('a receipt with no requirement attached has no acceptance block, and is valid', () => {
    for (const state of RECEIPT_STATES.filter((s) => s !== 'accepted')) {
      const doc = fixture(state);
      assert.equal('acceptance' in doc, false, state);
      assert.deepEqual(receiptProblems(doc), [], state);
    }
  });

  test('an acceptance block that names no requirement is rejected: an empty one would read as "nothing unmet"', () => {
    for (const requirementId of [null, '', undefined]) {
      const doc = { ...fixture('verified'), acceptance: { requirement: requirementId, met: [], unmet: [], unverified: [] } };
      assert.ok(receiptProblems(doc).some((p) => p.startsWith('#/acceptance/requirement')), String(requirementId));
    }
  });

  test('linkRequirement refuses a requirement with no id', () => {
    assert.throws(() => linkRequirement(fixture('verified'), { acceptanceCriteria: requirement.acceptanceCriteria }, { met: ['AC-1'] }), /has no id/);
    assert.throws(() => linkRequirement(fixture('verified'), null, {}), /has no id/);
  });

  test('linked, the block names the requirement and passes the rules', () => {
    const linked = linkRequirement(fixture('verified'), requirement, { met: ['AC-1'], unmet: [] });
    assert.equal(linked.acceptance.requirement, 'REQ-1');
    assert.deepEqual(receiptProblems(linked), []);
  });
});

describe('receipt.v1: not-verified (M94 review M6)', () => {
  test('a not-verified receipt says what was not verified, and is never reportable as done', () => {
    const doc = fixture('not-verified');
    assert.deepEqual(receiptProblems(doc), []);
    assert.equal(reportableAsDone(doc), false);
    assert.ok(receiptProblems({ ...doc, limitations: [] }).some((p) => p.startsWith('#/limitations')));
  });
});
