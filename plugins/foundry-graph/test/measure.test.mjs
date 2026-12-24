/** The measurement scripts of this checkout (evals/graph), and the rule that no claim precedes a run. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { project, write } from './helpers.mjs';
import { unbackedClaims, repositoryTexts } from '../scripts/claims.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const checkout = { skip: fs.existsSync(path.join(ROOT, 'evals', 'graph')) ? false : 'not a source checkout' };

test('REQ-GRAPH-011: the dry run prints a plan and an estimate and starts no session', checkout, () => {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'evals/graph/run.mjs'), '--dry-run'], { encoding: 'utf8', env: { ...process.env, PATH: '' } });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /30 questions x 2 arms = 60 sessions/);
  assert.match(r.stdout, /estimated tokens/);
  assert.match(r.stdout, /no session started/);
});

test('REQ-GRAPH-011: the question set is the frozen one', checkout, async () => {
  const { loadQuestions, QUESTIONS } = await import('../../../evals/graph/lib.mjs');
  assert.equal(loadQuestions().length, 30);
  assert.throws(() => loadQuestions(QUESTIONS, '0'.repeat(64)), /not the frozen set/);
});

test('REQ-GRAPH-011: a report labels its figures, and too many items without usage is could-not-measure', checkout, async () => {
  const { report } = await import('../../../evals/graph/report.mjs');
  const arm = (n) => ({ usage: { input_tokens: n, output_tokens: 1 }, found: 1 });
  const ok = report({ items: Array.from({ length: 10 }, () => ({ expected: 1, A0: arm(100), A1: arm(90) })) });
  assert.equal(ok.code, 0);
  assert.equal(ok.A0.tokens.label, 'measured');
  assert.deepEqual(ok.A0minusA1.ci95, [10, 10]);
  const bad = report({ items: [{ expected: 1, A0: arm(1), A1: arm(1) }, { expected: 1, A0: { usage: null }, A1: arm(1) }] });
  assert.equal(bad.code, 2);
  assert.equal(bad.verdict, 'could-not-measure');
  assert.equal(ok.A1.itemsWithoutGraphCommand, 10);
  const { outcome } = await import('../../../evals/graph/run.mjs');
  const { GRAPH_CLI } = await import('../../../evals/graph/lib.mjs');
  const stream = [
    { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash', input: { command: `node "${GRAPH_CLI}" importers a --root .` } }] } },
    { type: 'result', result: '- `b.mjs`\n', usage: { input_tokens: 1 } },
  ].map((e) => JSON.stringify(e)).join('\n');
  assert.deepEqual(outcome(stream, { expected: ['b.mjs', 'c.mjs'] }), { usage: { input_tokens: 1 }, costUsd: null, found: 1, graphCommands: 1 });
});

test('REQ-GRAPH-011: a token claim with no run behind it is named by file and line', () => {
  const root = project({ 'README.md': '# x\nThe graph spends fewer tokens.\n' });
  assert.deepEqual(unbackedClaims(root, ['README.md']), ['README.md:2']);
  write(root, 'README.md', 'With the graph, fewer tokens: [run](evals/runs/graph-2027-01-01-1.json).\n');
  write(root, 'evals/runs/graph-2027-01-01-1.json', JSON.stringify({ items: [{ A0: { usage: null }, A1: { usage: {} } }] }));
  assert.deepEqual(unbackedClaims(root, ['README.md']), ['README.md:1']);
  write(root, 'evals/runs/graph-2027-01-01-1.json', JSON.stringify({ items: [{ A0: { usage: {} }, A1: { usage: {} } }] }));
  assert.deepEqual(unbackedClaims(root, ['README.md']), []);
  write(root, 'README.md', 'With the graph, fewer tokens: [run](evals/runs/graph-missing.json).\n');
  assert.deepEqual(unbackedClaims(root, ['README.md']), ['README.md:1']);
});

test('REQ-GRAPH-011: a claim wrapped over two lines is one sentence; two sentences are not one claim', () => {
  const root = project({ 'README.md': 'Intro. With the project graph a session\nspends far fewer tokens.\n\nThe graph is new. Fewer tokens is another goal.\n- the graph\n- fewer tokens\n' });
  assert.deepEqual(unbackedClaims(root, ['README.md']), ['README.md:1']);
});

test('REQ-GRAPH-011: no README, site or plugin page of this repository claims a saving', checkout, () => {
  assert.deepEqual(unbackedClaims(ROOT, repositoryTexts(ROOT)), []);
});
