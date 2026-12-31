/** M100 · benign corpus per blocking gate: each gate has entries, none is blocked, the rate prints with its denominator. */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from './bounded-spawn.mjs';
import { parseCorpus, CORPUS_FILE, render } from '../lib/gate-corpus.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(HERE, '..', 'bin', 'emberdoor.mjs');
const GUARD_BASH = fs.readFileSync(path.join(HERE, '..', 'hooks', 'guard-bash.mjs'), 'utf8');

describe('gate benign corpus', () => {
  const { entries, rejected } = parseCorpus(fs.readFileSync(CORPUS_FILE, 'utf8'));

  test('every rule of guard-bash has at least 4 benign commands', () => {
    const rules = ['emberdoor-config-write', 'rm-recursive-force', 'git-push-force', 'git-reset-hard-remote', 'git-clean-force', 'db-drop', 'chmod-777', 'curl-pipe-shell', 'history-rewrite'];
    for (const r of rules) assert.ok(GUARD_BASH.includes(`id: '${r}'`), `${r} is no longer a guard-bash rule: update the corpus`);
    for (const rule of new Set(rules)) {
      assert.ok(entries.filter((e) => e.gate === rule).length >= 4, `${rule} has too few benign commands`);
    }
    assert.equal(rejected, 0);
  });

  test('emberdoor gates corpus prints the rate with its denominator per gate, and counts the three known false blocks', () => {
    const r = spawnSync('node', [CLI, 'gates', 'corpus'], { encoding: 'utf8', cwd: HERE });
    // Inline code that only prints the config path (emberdoor-config-write-6): blocked since the
    // exemption was removed (M100 re-review N2). The corpus keeps the case, so the rate shows it.
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /emberdoor-config-write: 1\/6 blocked/);
    assert.match(r.stdout, /rm-recursive-force: 0\/6 blocked, false-block rate 0\.0%/);
    // A branch or a task held in a variable: the gate cannot tell, so it asks. Both stay in the corpus, so the rate shows them (M117).
    assert.match(r.stdout, new RegExp(`production-change: 2/${entries.filter((e) => e.gate === 'production-change').length} blocked`));
    assert.match(r.stdout, new RegExp(`all gates: 3/${entries.length} blocked`));
  });

  test('exit 0 when no benign command is blocked, 1 when one is, 2 when the corpus is unreadable', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-corpus-test-'));
    const file = path.join(dir, 'c.jsonl');
    const command = ['rm', '-rf', 'build'].join(' ');
    fs.writeFileSync(file, `${JSON.stringify({ id: 'x', gate: 'rm-recursive-force', command })}\n`);
    const good = path.join(dir, 'good.jsonl');
    fs.writeFileSync(good, `${JSON.stringify({ id: 'y', gate: 'rm-recursive-force', command: 'ls build' })}\n`);
    assert.equal(spawnSync('node', [CLI, 'gates', 'corpus', good], { encoding: 'utf8', cwd: HERE }).status, 0);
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
  assert.match(text, /Coverage: the corpus holds commands for the guard-bash rules and for production-change/);
});
