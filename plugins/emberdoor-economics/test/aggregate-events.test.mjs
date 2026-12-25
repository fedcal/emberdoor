/** aggregate-events: what each kind of event adds to the report, and when there is nothing to report. */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../skills/ai-spend-report/scripts/aggregate-events.mjs', import.meta.url));
const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });

function project(lines) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'agg-'));
  dirs.push(d);
  fs.mkdirSync(path.join(d, '.emberdoor', 'metrics'), { recursive: true });
  if (lines) fs.writeFileSync(path.join(d, '.emberdoor', 'metrics', 'events.jsonl'), lines.join('\n'));
  return d;
}
const run = (d, ...a) => spawnSync(process.execPath, [SCRIPT, '--root', d, ...a], { encoding: 'utf8' });
const event = (kind, extra = {}, ts = '2026-11-10T10:00:00Z') => JSON.stringify({ ts, kind, ...extra });

test('each event is counted where it belongs, and a broken line is counted as broken', () => {
  const back = (tokens, agent = 'small') => event('subagent_return', { agent, tokens });
  const d = project([
    back(10), back(30), back(20), back(40), back(50), event('subagent_return', { agent: 'small' }),
    back(1000, 'big'), event('subagent_return'),
    event('blackboard_write', { agent: 'big', bytes: 12 }), event('blackboard_write', { agent: 'big', bytes: 8 }),
    event('session_end', { session: 'a' }), event('session_end', { session: 'a' }), event('session_end', { session: 'b' }),
    event('memory_search', { hits: 0 }), event('memory_search', { hits: 3 }), event('memory_write'),
    event('gate_blocked', { gate: 'tdd' }), event('gate_override_used'),
    event('contract_valid'), event('contract_valid'), event('contract_violation'),
    'not json',
    event('memory_write', {}, '2026-12-01T10:00:00Z'),
  ]);
  const r = run(d, '--format', 'json', '--since', '2026-11-01', '--until', '2026-11-30');
  assert.equal(r.status, 0, r.stderr);
  const report = JSON.parse(r.stdout);
  assert.deepEqual(report.agents.map((a) => a.agent), ['big', 'small', '(unnamed)']);
  assert.deepEqual(report.agents[1], { agent: 'small', runs: 6, runsWithTokenCount: 5, totalTokens: 150, p50Tokens: 30, p80Tokens: 40, maxTokens: 50 });
  assert.deepEqual([report.agents[2].p50Tokens, report.agents[2].maxTokens], [null, null]);
  assert.deepEqual(report.blackboardBytes, { big: 20 });
  assert.deepEqual(report.memory, { searches: 2, zeroHitSearches: 1, writes: 1 });
  assert.deepEqual(report.gates, { blocked: { tdd: 1 }, overridesUsed: 1 });
  assert.equal(report.derived.sessions, 2);
  assert.equal(report.derived.totalSubagentReturnTokens, 1150);
  assert.equal(report.derived.subagentReturnTokensPerSession, 575);
  assert.equal(report.derived.contractViolationRate, 0.333);
  assert.equal(report.parsing.linesMalformed, 1);
});

test('no metrics file: exit 2; a date that is no date is refused and nothing is reported', () => {
  const none = run(project(null));
  assert.equal(none.status, 2);
  assert.match(none.stderr, /No metrics file at .*events\.jsonl/);
  const bad = run(project([event('memory_write')]), '--since', 'yesterday');
  assert.notEqual(bad.status, 0);
  assert.equal(bad.stdout, '');
  assert.match(bad.stderr, /must be YYYY-MM-DD/);
});
