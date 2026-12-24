#!/usr/bin/env node
/**
 * Supplement to bench-hooks.mjs: the hooks that were silent there because their feature was off,
 * timed on their active path (evals/perf, item 1). Project config sets `lateral.enabled: true`;
 * subagent-firewall gets a reply over 3x handoffSummaryTokenBudget; model-switch gets from/to.
 * Every case's decision must be the same on every run.
 *
 * Usage: node evals/perf/bench-hooks-active.mjs [--n 100] [--scratch <dir>]
 * Writes evals/perf/results/hooks-active.json (with the raw samples).
 */
import fs from 'node:fs';
import path from 'node:path';
import { REPO, stats, timeNode, machineInfo, freshProject, writeResult, flags, scratchRoot } from './lib.mjs';

const f = flags(process.argv.slice(2));
const N = Number(f.n || 100);
const proj = freshProject(scratchRoot(f), 'hooks-active');
const cfgFile = path.join(proj, '.emberdoor', 'config.json');
const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
fs.writeFileSync(cfgFile, JSON.stringify({ ...cfg, lateral: { ...(cfg.lateral || {}), enabled: true } }, null, 2));
const budget = Number(cfg.handoffSummaryTokenBudget || 500);
const CORE = path.join(REPO, 'plugins', 'emberdoor-core');
const agent = 'emberdoor-dev:solution-architect';
const CASES = {
  'floor:empty-node': [path.join(proj, 'empty.mjs'), {}],
  'lateral-inject:pilot-agent': ['lateral-inject.mjs', { hook_event_name: 'SubagentStart', agent_type: agent }],
  'strike-check:no-strike-line': ['strike-check.mjs', { hook_event_name: 'SubagentStop', agent_type: agent, last_assistant_message: 'Here is the ADR.' }],
  'strike-check:with-strike-line': ['strike-check.mjs', { hook_event_name: 'SubagentStop', agent_type: agent, last_assistant_message: 'Here is the ADR.\nSTRIKE: skip (clear) - documented rename' }],
  [`subagent-firewall:reply-${budget * 3 * 4 + 400}-chars`]: ['subagent-firewall.mjs', { hook_event_name: 'SubagentStop', agent_type: agent, last_assistant_message: 'x'.repeat(budget * 3 * 4 + 400) }],
  'model-switch:from-to': ['model-switch.mjs', { hook_event_name: 'PostModelSwitch', from: 'claude-a', to: 'claude-b' }],
};
fs.writeFileSync(path.join(proj, 'empty.mjs'), '');
const decision = (r) => (r.status === 2 ? 'exit2' : `exit${r.status}:${r.stdout.trim() ? (JSON.parse(r.stdout).decision ?? (JSON.parse(r.stdout).hookSpecificOutput?.additionalContext ? 'context' : 'json')) : 'silent'}`);
const out = {};
for (const [id, [script, payload]] of Object.entries(CASES)) {
  const file = path.isAbsolute(script) ? script : path.join(CORE, 'hooks', script);
  const input = JSON.stringify({ cwd: proj, session_id: 'bench-active', ...payload });
  const env = { CLAUDE_PROJECT_DIR: proj, CLAUDE_PLUGIN_ROOT: CORE };
  const first = timeNode([file], { input, env, cwd: proj });
  const d = decision(first); const ms = []; let mismatches = 0;
  for (let i = 0; i < N; i += 1) { const r = timeNode([file], { input, env, cwd: proj }); ms.push(r.ms); if (decision(r) !== d) mismatches += 1; }
  out[id] = { decision: d, cold: Math.round(first.ms * 100) / 100, warm: stats(ms), mismatches, samples: ms.map((x) => Math.round(x * 100) / 100) };
  process.stderr.write(`${id}: ${d} p50 ${out[id].warm.p50} p95 ${out[id].warm.p95}\n`);
}
console.log(writeResult('hooks-active', { machine: machineInfo(), n: N, cases: out }));
