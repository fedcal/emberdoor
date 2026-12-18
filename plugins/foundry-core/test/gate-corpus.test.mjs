/** M100 · benign corpus per blocking gate: each gate has entries, none is blocked, the rate prints with its denominator. */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseCorpus, CORPUS_FILE, render } from '../lib/gate-corpus.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(HERE, '..', 'bin', 'foundry.mjs');
const GUARD_BASH = fs.readFileSync(path.join(HERE, '..', 'hooks', 'guard-bash.mjs'), 'utf8');

describe('gate benign corpus', () => {
  const { entries, rejected } = parseCorpus(fs.readFileSync(CORPUS_FILE, 'utf8'));

  test('every rule of guard-bash has at least 4 benign commands', () => {
    const rules = ['foundry-config-write', 'rm-recursive-force', 'git-push-force', 'git-reset-hard-remote', 'git-clean-force', 'db-drop', 'chmod-777', 'curl-pipe-shell', 'history-rewrite'];
    for (const r of rules) assert.ok(GUARD_BASH.includes(`id: '${r}'`), `${r} is no longer a guard-bash rule: update the corpus`);
    for (const rule of new Set(rules)) {
      assert.ok(entries.filter((e) => e.gate === rule).length >= 4, `${rule} has too few benign commands`);
    }
    assert.equal(rejected, 0);
  });

  test('foundry gates corpus prints the rate with its denominator per gate and exits 0 when nothing benign is blocked', () => {
    const r = spawnSync('node', [CLI, 'gates', 'corpus'], { encoding: 'utf8', cwd: HERE });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /rm-recursive-force: 0\/6 blocked, false-block rate 0\.0%/);
    assert.match(r.stdout, new RegExp(`all gates: 0/${entries.length} blocked`));
  });

  test('exit 1 when a benign command is blocked, 2 when the corpus is unreadable', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-corpus-test-'));
    const file = path.join(dir, 'c.jsonl');
    const command = ['rm', '-rf', 'build'].join(' ');
    fs.writeFileSync(file, `${JSON.stringify({ id: 'x', gate: 'rm-recursive-force', command })}\n`);
    const bad = spawnSync('node', [CLI, 'gates', 'corpus', file], { encoding: 'utf8', cwd: HERE });
    assert.equal(bad.status, 1);
    assert.match(bad.stdout, /rm-recursive-force: 1\/1 blocked, false-block rate 100\.0%/);
    assert.equal(spawnSync('node', [CLI, 'gates', 'corpus', path.join(dir, 'missing')], { encoding: 'utf8', cwd: HERE }).status, 2);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test('render handles an empty gate', () => {
    assert.match(render({ rows: [], total: 0, blockedTotal: 0 }), /n\/a/);
  });
});

test('review F6: each rate prints its Wilson interval and the corpus states its coverage', () => {
  const text = render({ rows: [{ gate: 'db-drop', blocked: 0, total: 4 }], total: 4, blockedTotal: 0 });
  assert.match(text, /db-drop: 0\/4 blocked, false-block rate 0\.0% \(95% interval 0-49%\)/);
  assert.match(text, /Coverage: the corpus holds commands for the guard-bash rules only/);
});
