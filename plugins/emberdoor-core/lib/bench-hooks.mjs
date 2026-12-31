/**
 * `emberdoor bench hooks | compare | noise` (ROADMAP M100, REQ-BENCH-P-001 to -004).
 *
 * Maintainer decision (2026-12-08): hook latency is MEASURED AND PUBLISHED, and there is no
 * latency budget and no CI gate on it. So `bench hooks` never exits 1 on a duration; it prints
 * p50/p95/max per hook and can write the figures to a file. `bench compare` is a local tool for a
 * person comparing two such files, and `bench noise` says how much two or more runs of the SAME
 * code differ, so nobody sets a regression threshold tighter than the machine's own noise.
 *
 * Exit codes: 0 measured / within, 1 violation (compare: a p95 regression above the threshold;
 * noise: a threshold tighter than the spread), 2 could not measure (unreadable file, hook cannot
 * run, usage). Node standard library only. Payloads hold no prompt text and no real path.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOOKS = path.join(HERE, '..', 'hooks');
const DEFAULT_N = 50;
const MAX_N = 1000;
const DEFAULT_THRESHOLD = 20;
const FORMAT = 'emberdoor-bench-hooks';
const SHORT = 'stop-verify, 50-line transcript';
const LONG = 'stop-verify, 20 MB transcript';
const LONG_BYTES = 20 * 2 ** 20;
const CLAIM = 'All tests pass.';
/** Loaded before a hook whose processor time is taken: it writes what the process used when it ends. */
const CPU_FILE = 'EMBERDOOR_BENCH_CPU';
const CPU_PROBE = `data:text/javascript,${encodeURIComponent(`import fs from 'node:fs'; process.on('exit', () => { const u = process.cpuUsage(); fs.writeFileSync(process.env.${CPU_FILE}, String((u.user + u.system) / 1000)); });`)}`;

/** One representative payload per timed hook. The state directory name is built, not written. */
const payloads = (root) => ({
  'guard-bash': { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'ls' } },
  'guard-write': { hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: path.join(root, 'bench-new.txt'), content: 'x\n' } },
  'connector-gate': { hook_event_name: 'PreToolUse', tool_name: 'mcp__bench__list_things', tool_input: {} },
  'track-read': { hook_event_name: 'PostToolUse', tool_name: 'Read', session_id: 'bench', tool_input: { file_path: path.join(root, 'bench-new.txt') }, tool_response: {} },
  'prompt-context': { hook_event_name: 'UserPromptSubmit', session_id: 'bench', prompt: 'hello' },
  'session-start': { hook_event_name: 'SessionStart', session_id: 'bench', source: 'startup' },
  'stop-verify': { hook_event_name: 'Stop', session_id: 'bench', last_assistant_message: 'ok' },
  // M94: the same turn at the end of a short and of a long session. The message holds a phrase the gate of
  // 0.3.5 knew, so that both readings of the transcript are timed.
  [SHORT]: { hook_event_name: 'Stop', session_id: 'bench', last_assistant_message: CLAIM, transcript_path: path.join(root, 'short.jsonl') },
  [LONG]: { hook_event_name: 'Stop', session_id: 'bench', last_assistant_message: CLAIM, transcript_path: path.join(root, 'long.jsonl') },
});

/** A command and its result, as Claude Code records them: two lines. */
const turn = (id, command) => [
  { message: { role: 'assistant', content: [{ type: 'tool_use', id, name: 'Bash', input: { command } }] } },
  { message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, is_error: false, content: '' }] } },
].map((l) => `${JSON.stringify(l)}\n`).join('');

/** What a person asks opens a turn. Both end with the same turn of 50 lines; the long one has 20 MB of earlier turns before it. */
function writeTranscripts(root) {
  const asked = `${JSON.stringify({ type: 'user', message: { role: 'user', content: 'Please go on.' } })}\n`;
  const tail = asked + turn('t0', 'npm test') + Array.from({ length: 23 }, (_, i) => turn(`t${i + 1}`, `ls ${i}`)).join('') + `${JSON.stringify({ message: { role: 'assistant', content: [{ type: 'text', text: CLAIM }] } })}\n`;
  const before = asked + turn('old', `echo ${'x'.repeat(2_000)}`);
  fs.writeFileSync(path.join(root, 'short.jsonl'), tail);
  fs.writeFileSync(path.join(root, 'long.jsonl'), before.repeat(Math.ceil(LONG_BYTES / before.length)) + tail);
}

/** Nearest-rank percentile of a numeric array (p in 0..100). */
export function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))];
}

const round = (x) => Math.round(x * 100) / 100;

/** One run: `{ ms, cpu }`, the wall time and, with `probe`, the processor time of the hook's process. */
function timeOnce({ script, input, probe }, root) {
  const cpuFile = path.join(root, 'cpu.txt');
  const args = probe ? ['--import', CPU_PROBE, script] : [script];
  const env = probe ? { ...process.env, [CPU_FILE]: cpuFile } : process.env;
  const start = performance.now();
  const r = spawnSync(process.execPath, args, { input: JSON.stringify({ cwd: root, ...input }), cwd: root, env, encoding: 'utf8', timeout: 30_000 });
  const ms = performance.now() - start;
  // Every payload here is an ordinary call each hook lets through (exit 0). Any other exit means
  // the hook did not run as measured (it failed to load, crashed or blocked): not a timing (F6).
  if (r.error || r.status !== 0) throw new Error('hook did not run');
  return { ms, cpu: probe ? Number(fs.readFileSync(cpuFile, 'utf8')) : null };
}

/**
 * Measure every hook `n` times in a throwaway project: `{ format, version, n, node, platform, hooks }`.
 * With `cold` (M85) each hook also has the time of its first start, which is not one of the `n`, and the
 * file says how long the machine had been on. A script timed in several cases has one first start.
 */
export function measureHooks(n, { cold = false } = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-bench-')));
  try {
    fs.mkdirSync(path.join(root, '.git'));
    const state = path.join(root, `.${'emberdoor'}`);
    fs.mkdirSync(state);
    fs.writeFileSync(path.join(state, 'config.json'), '{"hookTiming":false}');
    fs.writeFileSync(path.join(root, 'bench-new.txt'), 'x\n');
    writeTranscripts(root);
    const hooks = {};
    const cases = Object.entries(payloads(root)).map(([name, input]) => ({ name, input, script: path.join(HOOKS, `${name.split(',')[0]}.mjs`), probe: name === SHORT || name === LONG, runs: [] }));
    const first = new Map(); // the first start of each script: the warm-up run, not counted among the runs
    for (const c of cases) {
      const { ms } = timeOnce(c, root);
      if (!first.has(c.script)) first.set(c.script, { name: c.name, ms });
    }
    const started = Object.fromEntries([...first.values()].map((f) => [f.name, round(f.ms)]));
    // In turn, so that a change in the load of the machine falls on every case alike.
    for (let i = 0; i < n; i += 1) for (const c of cases) c.runs.push(timeOnce(c, root));
    for (const { name, runs, probe } of cases) {
      const samples = runs.map((r) => r.ms);
      hooks[name] = { p50: round(percentile(samples, 50)), p95: round(percentile(samples, 95)), max: round(Math.max(...samples)), n, ...(probe ? { cpu50: round(percentile(runs.map((r) => r.cpu), 50)) } : {}), ...(cold && started[name] !== undefined ? { cold: started[name] } : {}) };
    }
    return { format: FORMAT, version: 1, n, node: process.version, platform: process.platform, ...(cold ? { uptimeSeconds: Math.round(os.uptime()) } : {}), hooks };
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

/** M94: what a long transcript adds to the Stop gate, in processor time at the median. */
function transcriptLine({ hooks }) {
  const [long, short] = [hooks[LONG]?.cpu50, hooks[SHORT]?.cpu50];
  if (long === undefined || short === undefined) return [];
  return [`stop-verify: median processor time ${long} ms on a 20 MB transcript, ${short} ms on one of 50 lines (difference ${round(long - short)} ms)`];
}

export function renderHooks(m) {
  const w = Math.max(...Object.keys(m.hooks).map((k) => k.length)) + 2;
  const cold = m.uptimeSeconds !== undefined;
  const cell = (x) => String(x).padStart(8);
  return [
    `Emberdoor hook runtime cost: ${m.n} runs per hook, wall time in ms including Node start-up (${m.platform}, node ${m.node})`,
    `${'hook'.padEnd(w)}${cold ? cell('cold') : ''}${'p50'.padStart(8)}${'p95'.padStart(8)}${'max'.padStart(8)}`,
    ...Object.entries(m.hooks).map(([k, v]) => `${k.padEnd(w)}${cold ? cell(v.cold ?? '-') : ''}${String(v.p50).padStart(8)}${String(v.p95).padStart(8)}${String(v.max).padStart(8)}`),
    ...transcriptLine(m),
    ...(cold ? [`cold: the first start of each hook by this command, on a machine that had been on for ${m.uptimeSeconds} s. It is a real cold start only if no session ran the hooks since the machine started or the plugin changed: this command cannot tell whether one did.`] : []),
    'Measured and published; there is no latency budget and no gate on these figures.',
  ].join('\n');
}

const validP95 = (v) => v !== null && typeof v === 'object' && typeof v.p95 === 'number' && Number.isFinite(v.p95) && v.p95 > 0;

/** A bench file, keeping only hooks with a finite positive p95 (M100 review F5: never NaN). */
function readRun(file) {
  const m = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!m || m.format !== FORMAT || typeof m.hooks !== 'object' || m.hooks === null) throw new Error('not a bench file');
  return { ...m, hooks: Object.fromEntries(Object.entries(m.hooks).filter(([, v]) => validP95(v))) };
}

/** Hook names measured in every run, and those present in only some. */
function sharedHooks(runs) {
  const all = [...new Set(runs.flatMap((r) => Object.keys(r.hooks)))].sort();
  return { shared: all.filter((k) => runs.every((r) => r.hooks[k])), partial: all.filter((k) => !runs.every((r) => r.hooks[k])) };
}

const NOTHING_COMPARABLE = 'could-not-measure: the runs share no hook with a numeric p95, so nothing was compared.';

/** Hooks whose candidate p95 exceeds the baseline's by more than `threshold` percent. */
export function regressions(base, cand, threshold) {
  return Object.entries(cand.hooks)
    .filter(([k, v]) => base.hooks[k] && v.p95 > base.hooks[k].p95 * (1 + threshold / 100))
    .map(([k, v]) => ({ hook: k, base: base.hooks[k].p95, cand: v.p95, pct: round(((v.p95 - base.hooks[k].p95) / base.hooks[k].p95) * 100) }));
}

/** Largest relative p95 spread across the runs of one code version, in percent, over every hook. */
export function spread(runs) {
  const names = Object.keys(runs[0].hooks).filter((k) => runs.every((r) => r.hooks[k]));
  if (!names.length) return null;
  return round(Math.max(...names.map((k) => {
    const p = runs.map((r) => r.hooks[k].p95);
    return ((Math.max(...p) - Math.min(...p)) / percentile(p, 50)) * 100;
  })));
}

/**
 * Create `file` and write `text`; false when it exists (a link included, dangling or not). `wx` is
 * O_CREAT|O_EXCL, which never follows a link; O_NOFOLLOW is added where the platform has it.
 */
function writeNew(file, text, force = false) {
  let fd;
  try {
    // --force replaces a regular file; a link is still refused (lstat, then O_NOFOLLOW on open).
    if (force && fs.lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink()) return false;
    const mode = force ? fs.constants.O_TRUNC : fs.constants.O_EXCL;
    fd = fs.openSync(file, fs.constants.O_WRONLY | fs.constants.O_CREAT | mode | (fs.constants.O_NOFOLLOW ?? 0), 0o644);
  } catch (e) {
    if (e?.code === 'EEXIST' || e?.code === 'ELOOP') return false;
    throw e;
  }
  try { fs.writeSync(fd, text); } finally { fs.closeSync(fd); }
  return true;
}

const intArg = (v, lo, hi) => (/^\d{1,6}$/.test(String(v)) && Number(v) >= lo && Number(v) <= hi ? Number(v) : null);

/** Pull `--flag value` pairs; returns `{ flags, rest }` or null on a flag without a value. */
function split(args, names) {
  const flags = {};
  const rest = [];
  for (let i = 0; i < args.length; i += 1) {
    if (names.includes(args[i])) {
      if (i + 1 >= args.length) return null;
      flags[args[i]] = args[i + 1];
      i += 1;
    } else rest.push(args[i]);
  }
  return { flags, rest };
}

export function benchCommand(args, { out = console.log, errOut = console.error } = {}) {
  const [sub, ...more] = Array.isArray(args) ? args : [];
  const usage = () => { errOut('usage: emberdoor bench hooks [--n <1-1000>] [--cold] [--out <file> [--force]] | compare <base.json> <candidate.json> [--threshold <percent>] | noise <run.json> <run.json>... [--threshold <percent>]'); return 2; };
  try {
    if (sub === 'hooks') {
      const force = more.includes('--force');
      const p = split(more.filter((a) => !['--force', '--cold'].includes(a)), ['--n', '--out']);
      if (!p || p.rest.length) return usage();
      const n = p.flags['--n'] === undefined ? DEFAULT_N : intArg(p.flags['--n'], 1, MAX_N);
      if (n === null) return usage();
      const m = measureHooks(n, { cold: more.includes('--cold') });
      if (p.flags['--out'] && !writeNew(p.flags['--out'], `${JSON.stringify(m, null, 2)}\n`, force)) {
        out('could-not-measure: the --out file already exists or is a link; name a new file, or pass --force to replace a regular file.');
        return 2;
      }
      out(renderHooks(m));
      return 0;
    }
    if (sub === 'compare') {
      const p = split(more, ['--threshold']);
      const t = p && (p.flags['--threshold'] === undefined ? DEFAULT_THRESHOLD : intArg(p.flags['--threshold'], 1, 1000));
      if (!p || p.rest.length !== 2 || t === null) return usage();
      const runs = [readRun(p.rest[0]), readRun(p.rest[1])];
      const { shared, partial } = sharedHooks(runs);
      if (!shared.length) { out(NOTHING_COMPARABLE); return 2; }
      if (partial.length) out(`not compared: ${partial.join(', ')} (absent or without a numeric p95 in one run)`);
      const bad = regressions(runs[0], runs[1], t);
      for (const r of bad) out(`regression: ${r.hook} p95 ${r.base} ms -> ${r.cand} ms (+${r.pct}%, threshold ${t}%)`);
      out(bad.length ? `${bad.length} hook(s) regressed above ${t}%` : `no p95 regression above ${t}%`);
      return bad.length ? 1 : 0;
    }
    if (sub === 'noise') {
      const p = split(more, ['--threshold']);
      const t = p && (p.flags['--threshold'] === undefined ? null : intArg(p.flags['--threshold'], 1, 1000));
      if (!p || p.rest.length < 2 || t === 0) return usage();
      if (p.flags['--threshold'] !== undefined && t === null) return usage();
      const runs = p.rest.map(readRun);
      const { shared, partial } = sharedHooks(runs);
      const s = shared.length ? spread(runs) : null;
      if (s === null || !Number.isFinite(s)) { out(NOTHING_COMPARABLE); return 2; }
      if (partial.length) out(`not compared: ${partial.join(', ')} (absent or without a numeric p95 in one run)`);
      out(`measured p95 spread across ${p.rest.length} runs: ${s}%`);
      if (t !== null && t < s) { out(`rejected: a ${t}% threshold is tighter than the measured spread of ${s}%; use a threshold above it`); return 1; }
      return 0;
    }
    return usage();
  } catch {
    out('could-not-measure: a hook could not run or a bench file could not be read.');
    return 2;
  }
}
