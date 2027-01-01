/** M100 · benign corpus per blocking gate: each gate has entries, none is blocked, the rate prints with its denominator. */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from './bounded-spawn.mjs';
import { parseCorpus, CORPUS_FILE, measure, render } from '../lib/gate-corpus.mjs';
import { BUILT_IN_GATES } from '../lib/gates-report.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(HERE, '..', 'bin', 'emberdoor.mjs');

describe('gate benign corpus', () => {
  const { entries, rejected } = parseCorpus(fs.readFileSync(CORPUS_FILE, 'utf8'));

  test('every built-in gate that can refuse a call has at least 4 benign rows, and no row names another gate', () => {
    // These only ask, and a person answers: hooks/*.mjs record them as `gate_escalated`, never as `gate_blocked`.
    const asks = ['connector', 'emberdoor-config', 'growth-claim-substantiation', 'hooks-off', 'person-decision', 'protected-path', 'read-before-write'];
    // It asks too, and refuses only when nobody can be asked: measured all the same, because a project lists its own commands (M117).
    const measuredToo = ['production-change'];
    const hooks = ['core', 'growth'].flatMap((p) => { const dir = path.join(HERE, '..', '..', `emberdoor-${p}`, 'hooks'); return fs.readdirSync(dir).filter((n) => n.endsWith('.mjs')).map((n) => fs.readFileSync(path.join(dir, n), 'utf8')); }).join('\n');
    for (const gate of asks) assert.ok(!hooks.includes(`kind: 'gate_blocked', gate: '${gate}'`), `${gate} refuses now: give it benign rows`);
    const benign = entries.filter((e) => !e.control);
    const refusing = BUILT_IN_GATES.filter((g) => !asks.includes(g));
    for (const gate of refusing) assert.ok(benign.filter((e) => e.gate === gate).length >= 4, `${gate} has too few benign rows`);
    assert.deepEqual([...new Set(benign.map((e) => e.gate))].sort(), [...refusing].sort());
    assert.equal(new Set(entries.map((e) => e.id)).size, entries.length);
    assert.equal(rejected, 0);
  });

  test('emberdoor gates corpus prints the rate with its denominator per gate, and counts every known false refusal', () => {
    const r = spawnSync('node', [CLI, 'gates', 'corpus'], { encoding: 'utf8', cwd: HERE, timeout: 170_000 });
    // Found when the rows were written and kept, so that the rate shows them. A gate that is repaired changes its line here.
    // The inline code that only prints the config path is refused since M100 re-review N2.
    const known = { 'emberdoor-config-write': [1, 6], 'secret:github-token': [1, 4], 'secret:slack-token': [1, 4], 'secret:connection-string': [1, 4], 'command-too-long': [1, 6], 'verify-before-claiming': [3, 9], 'production-change': [2, 27] };
    // production-change: a branch or a task held in a variable, which the gate cannot tell, so it asks (M117).
    assert.equal(r.status, 1, r.stdout + r.stderr);
    const lines = r.stdout.split('\n').filter((l) => / blocked, false-block rate /.test(l) && !l.startsWith('all gates'));
    for (const line of lines) {
      const [, gate, blocked, total] = /^(\S+): (\d+)\/(\d+) blocked/.exec(line);
      assert.deepEqual([Number(blocked), known[gate]?.[1] ?? Number(total)], [known[gate]?.[0] ?? 0, Number(total)], line);
    }
    assert.match(r.stdout, new RegExp(`all gates: 10/${entries.filter((e) => !e.control).length} blocked`));
  });

  test('a control that is not refused is could-not-measure, for every hook', () => {
    const controls = entries.filter((e) => e.control);
    assert.deepEqual(controls.map((c) => c.gate).sort(), ['command-too-long', 'connector-approver', 'production-change', 'runtime-unsupported', 'second-state-folder', 'unreadable-input', 'verify-before-claiming']);
    const harmless = { ...controls.find((c) => c.gate === 'second-state-folder'), input: { tool_name: 'Write', tool_input: { file_path: 'a.txt', content: 'x' } } };
    assert.throws(() => measure([harmless]), /control of second-state-folder was not blocked/);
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
  assert.match(text, /Coverage: the gates that refuse a call, and production-change/);
});
