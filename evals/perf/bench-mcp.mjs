#!/usr/bin/env node
/**
 * MCP server start-up and per-call latency (evals/perf, items 4 and 5).
 *
 * Speaks newline-delimited JSON-RPC over stdio to plugins/emberdoor-core/mcp/server.mjs, exactly as
 * test/mcp.test.mjs does; the project is chosen with EMBERDOOR_PROJECT_DIR.
 *
 * - startup: spawn -> `initialize` reply, over STARTS fresh processes; the first tools/call on each
 *   fresh server is reported separately (first call), never mixed into steady state.
 * - steady state: one warm server, CALLS sequential calls per tool (closed model, one in flight).
 * - scaling: memory_search on the 19/200/2,000-fact projects bench-cli.mjs created, when
 *   evals/perf/results/cli.json names them.
 * Every reply is checked: a JSON-RPC error or `isError: true` is counted, not timed as a success.
 *
 * Usage: node evals/perf/bench-mcp.mjs [--starts 30] [--calls 500] [--scratch <dir>]
 * Writes evals/perf/results/mcp.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { REPO, LIB, RESULTS, stats, machineInfo, freshProject, writeResult, flags, scratchRoot } from './lib.mjs';

const f = flags(process.argv.slice(2));
const STARTS = Number(f.starts || 30);
const CALLS = Number(f.calls || 500);
const SERVER = path.join(REPO, 'plugins', 'emberdoor-core', 'mcp', 'server.mjs');
const scratch = scratchRoot(f);

class Client {
  constructor(root) {
    this.proc = spawn(process.execPath, [SERVER], { env: { ...process.env, EMBERDOOR_PROJECT_DIR: root }, stdio: ['pipe', 'pipe', 'pipe'] });
    this.buf = ''; this.id = 0; this.pending = new Map();
    this.proc.stderr.resume();
    this.proc.stdout.on('data', (d) => {
      this.buf += d;
      let nl;
      while ((nl = this.buf.indexOf('\n')) !== -1) {
        const lineText = this.buf.slice(0, nl); this.buf = this.buf.slice(nl + 1);
        if (!lineText.trim()) continue;
        const msg = JSON.parse(lineText);
        const p = this.pending.get(msg.id);
        if (p) { this.pending.delete(msg.id); p(msg); }
      }
    });
  }
  request(method, params) {
    const id = ++this.id;
    return new Promise((resolve) => { this.pending.set(id, resolve); this.proc.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`); });
  }
  notify(method) { this.proc.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method })}\n`); }
  async init() { const r = await this.request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'bench', version: '0' } }); this.notify('notifications/initialized'); return r; }
  call(name, args) { return this.request('tools/call', { name, arguments: args }); }
  close() { this.proc.stdin.end(); this.proc.kill(); }
}

const failed = (r) => Boolean(r.error || r.result?.isError);

const proj = freshProject(scratch, 'mcp');
const { writeFact } = await import(pathToFileURL(LIB).href);
for (let i = 0; i < 19; i += 1) {
  writeFact(proj, { type: 'decision', scope: 'project', confidence: 'high', source: `b${i}`, expires: null, title: `Database rule ${i} for topic${i}`, body: `**Why:** bench ${i}.\n**How to apply:** rule ${i}.`, tags: [`topic${i}`] });
}
fs.writeFileSync(path.join(proj, '.emberdoor', 'runbooks', 'bench-release.md'), '---\ntitle: Bench release\ntrigger: release\n---\n\n# Bench release\n\n1. Run the tests.\n2. Tag.\n');
const finding = (i) => ({ id: `F-${i}`, severity: 'info', title: 'Bench finding', summary: 'Synthetic finding for the MCP benchmark.', failureScenario: 'none: benchmark fixture', confidence: 'high' });

const CASES = {
  memory_search: () => ['memory_search', { query: 'database rule topic7' }],
  runbook_get: () => ['runbook_get', { slug: 'bench-release' }],
  runbook_list: () => ['runbook_list', {}],
  contract_validate: (i) => ['contract_validate', { schema: 'finding.v1', data: finding(i), agent: 'bench' }],
  blackboard_write: (i) => ['blackboard_write', { wave: 'bench', agent: `bench-${i % 10}`, schema: 'finding.v1', data: [finding(i)] }],
  token_report: () => ['token_report', {}],
};

// ------------------------------------------------------------- start-up and first call
const startup = []; const firstCall = []; let startErrors = 0;
for (let i = 0; i < STARTS; i += 1) {
  const t0 = performance.now();
  const c = new Client(proj);
  const init = await c.init();
  startup.push(performance.now() - t0);
  if (init.error || !init.result?.protocolVersion) startErrors += 1;
  const t1 = performance.now();
  const r = await c.call(...CASES.memory_search(0));
  firstCall.push(performance.now() - t1);
  if (failed(r)) startErrors += 1;
  c.close();
}

// ------------------------------------------------------------- steady state
async function steady(root, make, n) {
  const c = new Client(root);
  await c.init();
  await c.call(...make(0)); // warm-up call, discarded
  const ms = []; let errors = 0; let sample = '';
  for (let i = 1; i <= n; i += 1) {
    const t0 = performance.now();
    const r = await c.call(...make(i));
    ms.push(performance.now() - t0);
    if (failed(r)) { errors += 1; sample = JSON.stringify(r).slice(0, 200); }
  }
  c.close();
  return { ...stats(ms), errors, errorSample: sample, samples: ms.map((x) => Math.round(x * 1000) / 1000) };
}
const perCall = {};
for (const [name, make] of Object.entries(CASES)) {
  perCall[name] = await steady(proj, make, name === 'token_report' ? Math.min(CALLS, 100) : CALLS);
  process.stderr.write(`${name}: p50 ${perCall[name].p50} ms errors ${perCall[name].errors}\n`);
}

// ------------------------------------------------------------- scaling
const scaling = {};
const cliFile = path.join(RESULTS, 'cli.json');
if (fs.existsSync(cliFile)) {
  for (const [size, row] of Object.entries(JSON.parse(fs.readFileSync(cliFile, 'utf8')).scaling || {})) {
    if (!fs.existsSync(row.project)) continue;
    scaling[size] = {
      hit1pct: await steady(row.project, () => ['memory_search', { query: 'topic7' }], 200),
      noHit: await steady(row.project, () => ['memory_search', { query: 'zzqqnomatch' }], 200),
    };
    process.stderr.write(`memory_search @${size}: p50 ${scaling[size].hit1pct.p50}\n`);
  }
}

console.log(writeResult('mcp', { machine: machineInfo(), starts: STARTS, calls: CALLS, startup: stats(startup), firstCall: stats(firstCall), startErrors, perCall, scaling }));
