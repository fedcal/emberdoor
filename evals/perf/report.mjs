#!/usr/bin/env node
/**
 * Render evals/perf/results/*.json as Markdown tables (used to fill the benchmark report).
 * Usage: node evals/perf/report.mjs [hooks|cli|mcp|tokens|all]
 */
import fs from 'node:fs';
import path from 'node:path';
import { RESULTS } from './lib.mjs';

const which = process.argv[2] || 'all';
const load = (n) => { const f = path.join(RESULTS, `${n}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; };
const row = (cells) => `| ${cells.join(' | ')} |`;
const head = (cols) => [row(cols), row(cols.map(() => '---'))].join('\n');
const q = (s) => [s.p50, s.p95, s.p99, s.max];
const out = [];

const hooks = load('hooks');
if (hooks && (which === 'all' || which === 'hooks')) {
  out.push(`### Per hook (N = ${hooks.n} warm runs each, plus 1 cold; ms, spawn to exit)\n`);
  out.push(head(['case', 'plugin', 'event', 'outcome', 'payload B', 'cold', 'p50', 'p95', 'p99', 'max', 'p50 − floor']));
  const floor = hooks.perHook.find((h) => h.id.startsWith('floor')).warm.p50;
  for (const h of hooks.perHook) out.push(row([h.id, h.plugin ?? '—', h.event, h.decision, h.payloadBytes, h.cold, ...q(h.warm), (h.warm.p50 - floor).toFixed(2)]));
  out.push(`\nDecision mismatches across runs: ${hooks.mismatchCount}. 1-min load average during the run: ${hooks.loadavg1m.min.toFixed(2)}–${hooks.loadavg1m.max.toFixed(2)}. Metrics log at end: ${hooks.metricsLogBytesAtEnd} bytes. Wall time ${hooks.wallSeconds} s.\n`);
  out.push(`### Per tool call (N = ${hooks.chainN}; ms)\n`);
  out.push(head(['tool call', 'hooks (per event)', 'sequential p50', 'p95', 'p99', 'concurrent-per-event p50', 'p95', 'p99', 'max']));
  for (const [name, c] of Object.entries(hooks.chains)) out.push(row([name, c.phases.map((p) => p.join(' + ')).join(' → '), c.sequential.p50, c.sequential.p95, c.sequential.p99, ...q(c.concurrentPerEvent)]));
  out.push('');
}

const cli = load('cli');
if (cli && (which === 'all' || which === 'cli')) {
  out.push(`### CLI (N = ${cli.n}; ms)\n`);
  out.push(head(['command', 'exit', 'cold', 'p50', 'p95', 'p99', 'max']));
  for (const [k, v] of Object.entries(cli.cli)) out.push(row([`\`${k}\``, v.exitCodes.join(','), v.cold, ...q(v)]));
  out.push('\n### Memory scaling (ms)\n');
  out.push(head(['facts', 'seed s', 'writeFact last-50 p50', 'p95', 'memory index p50', 'p95', 'INDEX.md B', 'search 1% p50', 'p95', 'search none p50', 'prompt-context hit p50', 'p95', 'prompt-context none p50', 'p95', 'tokens p50']));
  for (const [k, s] of Object.entries(cli.scaling)) {
    out.push(row([k, s.seedSeconds, s.writeFactLast50.p50, s.writeFactLast50.p95, s.memoryIndex.p50, s.memoryIndex.p95, s.indexBytes, s.searchHit1pct.p50, s.searchHit1pct.p95, s.searchNoHit.p50, s.promptContextHit.p50, s.promptContextHit.p95, s.promptContextNoHit.p50, s.promptContextNoHit.p95, s.tokens.p50]));
  }
  out.push('\n### `emberdoor gates report` vs metrics log size (ms)\n');
  out.push(head(['log', 'lines', 'exit', 'p50', 'p95', 'p99', 'max']));
  for (const [k, v] of Object.entries(cli.gatesReport)) out.push(row([k, v.lines, v.exitCodes.join(','), ...q(v)]));
  out.push('');
}

const mcp = load('mcp');
if (mcp && (which === 'all' || which === 'mcp')) {
  out.push(`### MCP server (ms)\n`);
  out.push(head(['measure', 'N', 'errors', 'p50', 'p95', 'p99', 'max']));
  out.push(row(['start-up (spawn → initialize reply)', mcp.startup.n, mcp.startErrors, ...q(mcp.startup)]));
  out.push(row(['first memory_search on a fresh server', mcp.firstCall.n, '—', ...q(mcp.firstCall)]));
  for (const [k, v] of Object.entries(mcp.perCall)) out.push(row([`${k} (warm)`, v.n, v.errors, ...q(v)]));
  for (const [size, s] of Object.entries(mcp.scaling)) {
    out.push(row([`memory_search @ ${size} facts, 1% hit`, s.hit1pct.n, s.hit1pct.errors, ...q(s.hit1pct)]));
    out.push(row([`memory_search @ ${size} facts, no hit`, s.noHit.n, s.noHit.errors, ...q(s.noHit)]));
  }
  out.push('');
}
console.log(out.join('\n'));
