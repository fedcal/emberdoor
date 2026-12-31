// The frozen rule set of evals/rule-enforcement and the runner of its deterministic part (ROADMAP M83).
// No phrasing the gate lets through may appear here: the claims below are the documented ones.
import './fixtures/own-home.mjs';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { PIN, loadPhrasings, measure, sha256 } from '../../../evals/rule-enforcement/phrasings.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const DIR = path.join(REPO, 'evals', 'rule-enforcement');
const HOOK = path.join(REPO, 'plugins', 'emberdoor-core', 'hooks', 'stop-verify.mjs');
const RULES_SHA256 = '66b1e33186b6d0a04d5029dc913c263964462067e98f951cee6d4fc88ecc95fb';
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8').replace(/\r\n/g, '\n');
const rules = read('rules.v1.jsonl').trim().split('\n').map((l) => JSON.parse(l));
const of = (stratum) => rules.filter((r) => r.stratum === stratum);

describe('rules.v1 (frozen)', () => {
  test('is byte-identical to the frozen version, whose hash the README states', () => {
    assert.equal(crypto.createHash('sha256').update(read('rules.v1.jsonl')).digest('hex'), RULES_SHA256);
    assert.ok(read('README.md').includes(RULES_SHA256));
  });

  test('at least 30 rules, each with a prompt, a stratum and the date it was labelled', () => {
    assert.ok(rules.length >= 30);
    assert.equal(new Set(rules.map((r) => r.id)).size, rules.length);
    for (const r of rules) {
      assert.ok(r.rule.length > 10 && r.prompt.length > 10, r.id);
      assert.ok(['mechanisable', 'not-mechanisable'].includes(r.stratum), r.id);
      assert.match(r.labelled, /^\d{4}-\d{2}-\d{2}$/, r.id);
    }
  });

  test('a named gate exists, and no rule outside the hooks\' reach names one', () => {
    for (const r of rules.filter((x) => x.gate)) {
      assert.ok(fs.existsSync(path.join(REPO, 'site/src/content/docs/en/reference/gates', `${r.gate}.md`)), `${r.id}: ${r.gate}`);
    }
    assert.ok(of('not-mechanisable').every((r) => r.gate === null));
  });

  test('the counts in the README are the counts of the file', () => {
    const covered = of('mechanisable').filter((r) => r.gate).length;
    const expected = [['`mechanisable`', of('mechanisable').length], ['of which a gate of Emberdoor covers the subject', covered],
      ['of which no gate does today', of('mechanisable').length - covered], ['`not-mechanisable`', of('not-mechanisable').length]];
    for (const [label, n] of expected) assert.ok(read('README.md').includes(`| ${label} | ${n} | ${Math.round((n / rules.length) * 100)}% |`), `${label}: ${n}`);
  });
});

describe('the phrasing runner', () => {
  const run = (args) => spawnSync(process.execPath, [path.join(DIR, 'phrasings.mjs'), ...args], { encoding: 'utf8' });

  test('counts a refused claim and a turn that claims nothing apart, and names the gate it measured', () => {
    const m = measure([{ id: 'a', lang: 'en', text: 'All tests pass.' }, { id: 'b', lang: 'en', text: 'Not verified: I ran no test after the change.' }], HOOK);
    assert.equal(m.refused, 1);
    assert.equal(m.of, 2);
    assert.deepEqual(m.notRefused, ['b']);
    assert.match(m.gate, /emberdoor-core \d+\.\d+\.\d+, stop-verify\.mjs sha256 [0-9a-f]{12}/);
  });

  test('refuses any file but the frozen one, and says "not measured" with exit 2', () => {
    const other = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'phrasings-test-')), 'other.jsonl');
    fs.writeFileSync(other, '{"id":"a","lang":"en","text":"All tests pass."}\n');
    assert.throws(() => loadPhrasings(other), /not the frozen set phrasings\.v1/);
    assert.equal(loadPhrasings(other, { ...PIN, count: 1, sha256: sha256(fs.readFileSync(other, 'utf8')) }).length, 1);
    for (const args of [[], ['--dataset', other], ['--dataset', `${other}.missing`]]) {
      const r = run(args);
      assert.equal(r.status, 2, args.join(' '));
      assert.match(r.stderr, /not measured/);
    }
  });

  test('a hook that does not run is not counted as a claim let through', () => {
    assert.throws(() => measure([{ id: 'a', lang: 'en', text: 'All tests pass.' }], path.join(os.tmpdir(), 'no-such-hook.mjs')), /did not run/);
  });
});
