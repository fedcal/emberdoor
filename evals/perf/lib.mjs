/**
 * Shared helpers for the Emberdoor runtime performance benchmarks (evals/perf).
 *
 * Node standard library only. Nothing here calls a model, the network or the main checkout's
 * `.emberdoor/`: every benchmark runs against a throwaway project created with `emberdoor init`
 * under a scratch directory passed in by the caller (or os.tmpdir()).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const CORE = path.join(REPO, 'plugins', 'emberdoor-core');
export const CLI = path.join(CORE, 'bin', 'emberdoor.mjs');
export const LIB = path.join(CORE, 'lib', 'emberdoor.mjs');
export const RESULTS = path.join(REPO, 'evals', 'perf', 'results');

/** Nearest-rank percentile over an already sorted array. */
export function pct(sorted, p) {
  if (!sorted.length) return NaN;
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
  return sorted[Math.min(rank, sorted.length) - 1];
}

const r2 = (x) => Math.round(x * 100) / 100;

/** p50/p95/p99/max/min/mean of a list of millisecond samples, rounded to 0.01 ms. */
export function stats(samples) {
  const s = [...samples].sort((a, b) => a - b);
  const mean = s.reduce((a, b) => a + b, 0) / (s.length || 1);
  return { n: s.length, min: r2(s[0]), p50: r2(pct(s, 50)), p95: r2(pct(s, 95)), p99: r2(pct(s, 99)), max: r2(s[s.length - 1]), mean: r2(mean) };
}

/** Spawn `node <args>` synchronously and time it from spawn to exit. */
export function timeNode(args, { input = '', env = {}, cwd } = {}) {
  const t0 = performance.now();
  const r = spawnSync(process.execPath, args, {
    input, cwd, encoding: 'utf8', env: { ...process.env, ...env }, maxBuffer: 64 * 1024 * 1024,
  });
  const ms = performance.now() - t0;
  return { ms, status: r.status, stdout: r.stdout || '', stderr: r.stderr || '', error: r.error };
}

/** What a reader needs to judge the numbers: the machine, the runtime and the build. */
export function machineInfo() {
  const git = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: REPO, encoding: 'utf8' });
  const branch = spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: REPO, encoding: 'utf8' });
  const cpus = os.cpus();
  return {
    date: new Date().toISOString(),
    node: process.version,
    platform: `${os.type()} ${os.release()} ${os.arch()}`,
    cpu: cpus[0]?.model ?? 'unknown',
    cpuCount: cpus.length,
    memGiB: Math.round(os.totalmem() / 2 ** 30),
    loadavg: os.loadavg().map(r2),
    build: git.stdout.trim(),
    branch: branch.stdout.trim(),
  };
}

/** A fresh project directory with `emberdoor init` run in it. Returns its absolute path. */
export function freshProject(scratch, label) {
  fs.mkdirSync(scratch, { recursive: true });
  const dir = fs.mkdtempSync(path.join(scratch, `${label}-`));
  const r = spawnSync(process.execPath, [CLI, 'init'], {
    cwd: dir, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: dir },
  });
  if (r.status !== 0) throw new Error(`emberdoor init failed in ${dir}: ${r.stderr}`);
  return dir;
}

/** Write a JSON result file under evals/perf/results and return its path. */
export function writeResult(name, data) {
  fs.mkdirSync(RESULTS, { recursive: true });
  const file = path.join(RESULTS, `${name}.json`);
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
  return file;
}

/** Parse `--name value` flags into an object; bare `--flag` becomes true. */
export function flags(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (!argv[i].startsWith('--')) continue;
    const key = argv[i].slice(2);
    const next = argv[i + 1];
    out[key] = next && !next.startsWith('--') ? (i += 1, next) : true;
  }
  return out;
}

/** Default scratch root: $EMBERDOOR_BENCH_SCRATCH, else a directory under os.tmpdir(). */
export function scratchRoot(f) {
  return path.resolve(f.scratch || process.env.EMBERDOOR_BENCH_SCRATCH || path.join(os.tmpdir(), 'emberdoor-perf'));
}
