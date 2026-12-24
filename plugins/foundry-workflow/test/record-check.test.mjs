// The rules of design.v1, plan.v2 and debug.v1 that the schema language cannot say, run as a real
// process. Each numbered contract line of the script's header is a test.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'record-check.mjs');

describe('record-check', () => {
  let dir;
  before(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'record-check-')); });
  after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const run = (doc, ...args) => {
    const file = path.join(dir, 'r.json');
    fs.writeFileSync(file, typeof doc === 'string' ? doc : JSON.stringify(doc));
    return spawnSync(process.execPath, [SCRIPT, ...args, file], { encoding: 'utf8' });
  };
  const is = (r, code, pattern) => {
    assert.equal(r.status, code, r.stdout + r.stderr);
    if (pattern) assert.match(r.stdout + r.stderr, pattern);
  };

  const approach = (name, chosen) => ({ name, tradeoffs: 't', chosen });
  const design = (over = {}) => ({ schema: 'design.v1', intent: 'i', why: 'w', approaches: [approach('a', true), approach('b', false)], ...over });
  const approved = (doc, over = {}) => ({ ...doc, approval: { by: 'Owner', at: '2026-12-24', contentHash: run(doc, '--hash').stdout.trim(), ...over } });

  test('1: a design that is not a draft has exactly one chosen approach', () => {
    is(run(design()), 0);
    for (const chosen of [[false, false], [true, true]]) {
      const doc = design({ approaches: [approach('a', chosen[0]), approach('b', chosen[1])] });
      is(run(doc), 1, /exactly one/);
      is(run({ ...doc, draft: true }), 0);
    }
  });
  test('1: observed behaviour is marked unless the design is a draft', () => {
    const doc = design({ observedBehaviour: [{ behaviour: 'x', evidence: 'a:1', status: 'observed' }] });
    is(run(doc), 1, /keep, change or drop/);
    is(run({ ...doc, draft: true }), 0);
  });
  test('2: the hash is sha256 of the canonical form without approval and producedBy', () => {
    const doc = { why: 'w', schema: 'design.v1', list: [2, { b: 1, a: 'é' }], producedBy: 'x', approval: {} };
    const canonical = '{"list":[2,{"a":"é","b":1}],"schema":"design.v1","why":"w"}';
    assert.equal(run(doc, '--hash').stdout.trim(), `sha256:${crypto.createHash('sha256').update(canonical).digest('hex')}`);
  });
  test('2: line breaks and Unicode form inside values do not change the hash', () => {
    const hash = (why) => run(design({ why }), '--hash').stdout.trim();
    assert.equal(hash('caf\u00e9\nsecond line'), hash('cafe\u0301\r\nsecond line'));
    assert.equal(hash('a\nb'), hash('a\rb'));
    assert.notEqual(hash('a\nb'), hash('a b'));
  });
  test('3: an approval holds for the content it was given for and no other', () => {
    const doc = approved(design());
    is(run(doc, '--approved'), 0);
    is(run({ ...doc, producedBy: 'someone-else' }, '--approved'), 0);
    is(run({ ...doc, why: 'changed afterwards' }, '--approved'), 1, /changed after/);
    is(run({ ...doc, approaches: [approach('a', false), approach('b', true)] }, '--approved'), 1, /changed after/);
    is(run(design(), '--approved'), 1, /no approval/);
    is(run(approved(design({ draft: true })), '--approved'), 1, /draft/);
  });
  test('3: an approval recorded for another branch does not cover this one', () => {
    const doc = approved(design(), { branch: 'feat/a' });
    is(run(doc, '--approved', '--branch', 'feat/a'), 0);
    is(run(doc, '--approved', '--branch', 'feat/b'), 1, /branch feat\/a/);
  });
  test('4: a run or verify step needs its command and what is expected', () => {
    const plan = (step) => ({ schema: 'plan.v2', tasks: [{ id: 't1', steps: [step] }] });
    is(run(plan({ kind: 'run', command: 'x', expected: 'y' })), 0);
    is(run(plan({ kind: 'implement' })), 0);
    for (const kind of ['run', 'verify']) {
      is(run(plan({ kind, command: 'x' })), 1, /t1.*expected/);
      is(run(plan({ kind, expected: 'y' })), 1, /t1.*command/);
    }
  });
  test('5: fixed needs the root cause and a check that failed before the fix', () => {
    const fixed = { schema: 'debug.v1', status: 'fixed', rootCause: 'c', regressionTest: { name: 't', failedBeforeFix: true } };
    is(run(fixed), 0);
    is(run({ ...fixed, rootCause: undefined }), 1, /mitigated/);
    is(run({ ...fixed, regressionTest: undefined }), 1, /mitigated/);
    is(run({ ...fixed, regressionTest: { name: 't', failedBeforeFix: false } }), 1);
    for (const status of ['mitigated', 'not-reproduced', 'investigating']) is(run({ schema: 'debug.v1', status }), 0);
  });
  test('exit 2, never a pass, when it cannot tell', () => {
    is(run('not json'), 2, /could not tell/);
    is(run({ schema: 'review.v2' }), 2);
    is(run({ schema: 'design.v1' }), 2);
    is(run({ schema: 'plan.v2', tasks: 'x' }), 2);
    is(run(design(), '--nope'), 2);
    is(run({ schema: 'debug.v1', status: 'fixed' }, '--approved'), 2);
    is(spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' }), 2);
  });
});
