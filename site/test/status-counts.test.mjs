import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countGateRows, statusProblems } from '../scripts/lib/status-counts.mjs';

const index = [
  '| Gate | Hook | Decision |',
  '|---|---|---|',
  '| [`db-drop`](/en/reference/gates/db-drop/) | `guard-bash.mjs` | deny |',
  '| [`secrets`](/en/reference/gates/secrets/) | `guard-write.mjs` | deny |',
].join('\n');

const good = {
  gates: 2,
  pluginCount: 1,
  plugins: [{ id: 'emberdoor-core', version: '0.3.5', agents: 4, skills: 9 }],
  roadmap: { ticked: 95, total: 1106 },
  tests: { passed: 10, failed: 0 },
};

test('counts the gate rows of the index as the site links them', () => {
  assert.equal(countGateRows(index), 2);
});

test('accepts complete counts, with no failed test', () => {
  assert.deepEqual(statusProblems(good, 2), []);
});

test('refuses zero gates', () => {
  assert.match(statusProblems({ ...good, gates: 0 }, 0).join('\n'), /gates/);
});

test('refuses a gate count that differs from the number of gate pages', () => {
  assert.match(statusProblems(good, 3).join('\n'), /3 gate pages/);
});

test('refuses each count that is zero or missing', () => {
  const broken = [
    { pluginCount: 0, plugins: [] },
    { plugins: [{ id: 'a', agents: 0, skills: 1, version: '1' }] },
    { plugins: [{ id: 'a', agents: 1, skills: 0, version: '1' }] },
    { plugins: [{ id: 'a', agents: 1, skills: 1 }] },
    { roadmap: { ticked: 0, total: 1106 } },
    { roadmap: { ticked: 95 } },
    { tests: { failed: 0 } },
    { tests: { passed: 0, failed: 0 } },
    { tests: { passed: 10 } },
  ];
  for (const change of broken) assert.ok(statusProblems({ ...good, ...change }, 2).length > 0, JSON.stringify(change));
});
