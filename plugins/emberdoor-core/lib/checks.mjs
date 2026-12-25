/**
 * The kernel check runner (ROADMAP M11, §2.3, §4.7). Node standard library only.
 *
 *   runCheck(spec, opts)          run one check, resolve to a check-result.v1 object. Never rejects
 *                                 for anything the check does; rejects only on a programming error
 *                                 (no pluginDir, a plugin or check id no contract can carry).
 *   runChecks(specs, opts)        the same for a list, in order.
 *   classifyExit(ending)          the exit-code mapping as a pure function.
 *   checkResultProblems(result)   the status/exitCode/reason rules the schema subset cannot express.
 *   writeCheckResult(root, r, {wave})  validate, then write .emberdoor/blackboard/<wave>/<plugin>.<checkId>.json.
 *
 * THE MAPPING. A check exits 0 (clean), 1 (violations found) or 2 (could not measure):
 *   0 -> pass · 1 -> fail · 2 -> could-not-measure (reason exit-2).
 * A HEURISTIC check (spec `heuristic: true`, or `"heuristic": true` in a JSON object on its stdout)
 * cannot tell clean from "nothing it knows how to see": its exit 0 is review (reason heuristic),
 * never pass (ROADMAP §2.3). Stdout can only raise a check to heuristic, never lower a spec that
 * says it is.
 * Everything else is could-not-measure with a reason, never pass: another exit code
 * (unexpected-exit-code), an uncaught error (crash), the timeout (timeout), a signal (signal),
 * output past the buffer (output-overflow), a process that could not start (spawn-error), a
 * script that is not there (script-missing) and a malformed spec (invalid-spec).
 *
 * IN-PROCESS KINDS (M12). The pack.v2 kinds glob, regex and json-path run inside this process
 * (lib/check-kinds.mjs) against the project root (`opts.cwd`), with the same three codes and
 * the same mapping: expectation met 0, not met 1, input missing or unparseable 2. A check that
 * expects absence and finds nothing is heuristic, so it is review, never pass. A walk past
 * MAX_WALK entries is output-overflow. `unsupported-kind` stays in the contract for a kind a
 * future runner adds; this runner executes all four.
 *
 * WHY A PRELOAD. Node exits 1 on an uncaught exception, which is indistinguishable from "violations
 * found". Every check is spawned as `node --import lib/check-preload.mjs <script>`; the preload
 * turns an uncaught error into exit 70 plus a stderr marker, read here as reason `crash`.
 *
 * SPAWNING. execFile(process.execPath, argv) with no shell: arguments are argv entries, never
 * parsed by sh or cmd.exe, and the command is the running node binary, so Windows needs no
 * PATHEXT lookup. The spec shape is the one pack.v2 `checks[]` uses (§4.7):
 * { plugin, checkId, kind: script|glob|regex|json-path, target, args[], heuristic?, pattern?, flags?,
 *   path?, expect?, equals? }. A script target is relative to the plugin root; every other target
 * is relative to the project root.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { paths, validate, loadSchema } from './emberdoor.mjs';
import { safeWrite } from './safe-write.mjs';
import { IN_PROCESS_KINDS, specProblem, runInProcess, confineTarget } from './check-kinds.mjs';

export const RUNNER_NAME = 'emberdoor-core/lib/checks.mjs';
export const CRASH_EXIT_CODE = 70;
export const CRASH_MARKER = 'EMBERDOOR_CHECK_CRASH';
export const KINDS = Object.freeze(['script', 'glob', 'regex', 'json-path']);
export const DEFAULT_TIMEOUT_MS = 60_000;
export const DEFAULT_MAX_BUFFER = 16 * 1024 * 1024;
export const DEFAULT_WAVE = 'checks';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PRELOAD_URL = pathToFileURL(path.join(HERE, 'check-preload.mjs')).href;
const CORE_MANIFEST = path.join(HERE, '..', '.claude-plugin', 'plugin.json');
const SCHEMA_ID = 'check-result.v1';
const ID = /^[a-z0-9][a-z0-9-]*$/;
const ID_MAX = 80;
const WAVE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/;
const SCRIPT_EXT = new Set(['.mjs', '.js', '.cjs']);
const EXCERPT_MAX = 600;
const TARGET_MAX = 300;

const DETAIL = {
  heuristic: 'A heuristic check exited 0; a human must judge the result before it counts as clean.',
  'exit-2': 'The check exited 2: it could not measure its input.',
  'unexpected-exit-code': 'The check exited with a code outside 0, 1 and 2, so its verdict is unknown.',
  crash: 'The check crashed with an uncaught error before reaching a verdict.',
  timeout: 'The check did not finish inside its timeout and was stopped.',
  signal: 'The check was ended by a signal, or ended without an exit code.',
  'output-overflow': 'The check wrote more output than the runner buffers, and was stopped.',
  'spawn-error': 'The check process could not be started.',
};

/** Read the runner's version from the emberdoor-core manifest; never typed by hand. */
export function runnerVersion(manifestFile = CORE_MANIFEST) {
  try {
    const v = JSON.parse(fs.readFileSync(manifestFile, 'utf8')).version;
    return typeof v === 'string' && v ? v : 'unknown';
  } catch {
    return 'unknown';
  }
}

/** The mapping from how a process ended to { status, exitCode, signal, reason, reasonDetail }. */
export function classifyExit({ code = null, signal = null, timedOut = false, overflow = false, spawnError = null, stderr = '', heuristic = false } = {}) {
  const cnm = (reason, extra = '') => ({
    status: 'could-not-measure', exitCode: Number.isInteger(code) ? code : null, signal: signal ?? null,
    reason, reasonDetail: `${DETAIL[reason]}${extra}`,
  });
  if (spawnError) return { ...cnm('spawn-error', ` (${spawnError})`), exitCode: null };
  if (overflow) return { ...cnm('output-overflow'), exitCode: null };
  if (timedOut) return { ...cnm('timeout'), exitCode: null };
  if (!Number.isInteger(code)) return { ...cnm('signal', signal ? ` (${signal})` : ''), exitCode: null };
  if (code === 0 && heuristic) return { status: 'review', exitCode: 0, signal: null, reason: 'heuristic', reasonDetail: DETAIL.heuristic };
  if (code === 0) return { status: 'pass', exitCode: 0, signal: null, reason: null };
  if (code === 1) return { status: 'fail', exitCode: 1, signal: null, reason: null };
  if (code === 2) return cnm('exit-2');
  if (code === CRASH_EXIT_CODE && String(stderr).includes(CRASH_MARKER)) return cnm('crash');
  return cnm('unexpected-exit-code', ` (exit ${code})`);
}

/** Cross-field rules for a check-result.v1 object. An empty array means consistent. */
export function checkResultProblems(r) {
  const problems = [];
  const nullReason = () => { if (r.reason !== null) problems.push(`reason must be null when status is ${r.status}`); };
  if (r.status === 'pass') {
    if (r.exitCode !== 0) problems.push('status pass requires exitCode 0');
    if (r.heuristic === true) problems.push('a heuristic check is never pass: exit 0 is review');
    nullReason();
  } else if (r.status === 'review') {
    if (r.exitCode !== 0) problems.push('status review requires exitCode 0');
    if (r.reason !== 'heuristic') problems.push('status review requires reason heuristic');
  } else if (r.status === 'fail') {
    if (r.exitCode !== 1) problems.push('status fail requires exitCode 1');
    nullReason();
  } else if (r.status === 'could-not-measure') {
    if (r.reason === null || r.reason === undefined) problems.push('status could-not-measure needs a reason');
    if (r.exitCode === 0 || r.exitCode === 1) problems.push('status could-not-measure cannot carry exitCode 0 or 1');
    if (r.reason === 'exit-2' && r.exitCode !== 2) problems.push('reason exit-2 requires exitCode 2');
  }
  if (r.reason === 'heuristic' && r.status !== 'review') problems.push('reason heuristic belongs to status review only');
  if (r.exitCode === 2 && r.reason !== 'exit-2') problems.push('exitCode 2 requires reason exit-2');
  if (Date.parse(r.finishedAt) < Date.parse(r.startedAt)) problems.push('finishedAt is before startedAt');
  return problems;
}

/** Keep the last `max` characters: a check prints its verdict last. */
function tail(text, max = EXCERPT_MAX) {
  const s = String(text);
  return s.length <= max ? s : `…${s.slice(-(max - 1))}`;
}

const shown = (a) => (/[\s"'$;&|<>`%]/.test(a) || a === '' ? JSON.stringify(a) : a);

/** Validate the spec's target and args. Returns { file, target, args } or { invalid, target, args }. */
function resolveTarget(spec, pluginDir) {
  const raw = typeof spec.target === 'string' ? spec.target : '';
  const target = (raw.replace(/\\/g, '/') || '(empty)').slice(0, TARGET_MAX);
  const args = Array.isArray(spec.args ?? []) ? [...(spec.args ?? [])] : null;
  if (!args || args.some((a) => typeof a !== 'string')) return { invalid: 'args must be an array of strings', target, args: [] };
  if (spec.heuristic !== undefined && typeof spec.heuristic !== 'boolean') return { invalid: 'heuristic must be true or false', target, args };
  if (!raw) return { invalid: 'target is empty', target, args };
  if (path.isAbsolute(raw) || path.win32.isAbsolute(raw)) return { invalid: 'target must be relative to the plugin root', target, args };
  const normal = path.posix.normalize(raw.replace(/\\/g, '/'));
  if (normal === '..' || normal.startsWith('../')) return { invalid: 'target leaves the plugin root', target, args };
  if (!SCRIPT_EXT.has(path.posix.extname(normal))) return { invalid: 'target must be a .mjs, .js or .cjs file', target, args };
  return { file: path.join(pluginDir, ...normal.split('/')), target: normal.slice(0, TARGET_MAX), args };
}

function assertIds(spec, opts) {
  for (const key of ['plugin', 'checkId']) {
    const v = spec?.[key];
    if (typeof v !== 'string' || !ID.test(v) || v.length > ID_MAX) {
      throw new TypeError(`${key} must be kebab-case (${ID}) and at most ${ID_MAX} characters, got ${JSON.stringify(v)}`);
    }
  }
  if (typeof opts?.pluginDir !== 'string' || !opts.pluginDir) throw new TypeError('opts.pluginDir is required');
}

function spawnCheck(file, args, { cwd, env, timeoutMs, maxBuffer }) {
  return new Promise((resolve) => {
    const argv = ['--import', PRELOAD_URL, file, ...args];
    const options = { cwd, env, timeout: timeoutMs, maxBuffer, windowsHide: true, encoding: 'utf8', shell: false };
    execFile(process.execPath, argv, options, (error, stdout, stderr) => {
      resolve({ error, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') });
    });
  });
}

/** True when stdout is one JSON object that declares `"heuristic": true`. Anything else is not a declaration. */
function declaresHeuristic(stdout) {
  try {
    const parsed = JSON.parse(stdout.trim());
    return parsed !== null && typeof parsed === 'object' && parsed.heuristic === true;
  } catch {
    return false;
  }
}

/** Translate execFile's error object into the input classifyExit takes. */
function endingOf({ error, stderr }) {
  if (!error) return { code: 0 };
  if (error.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') return { overflow: true, signal: error.signal ?? null };
  if (typeof error.code === 'string') return { spawnError: error.code };
  if (error.killed) return { timedOut: true, signal: error.signal ?? null };
  return { code: Number.isInteger(error.code) ? error.code : null, signal: error.signal ?? null, stderr };
}

function evidenceOf(target, args, run) {
  const evidence = [{ kind: 'command', ref: tail(['node', target, ...args.map(shown)].join(' ')) }];
  if (run.stdout) evidence.push({ kind: 'stdout', ref: `stdout (last ${EXCERPT_MAX} characters)`, excerpt: tail(run.stdout) });
  if (run.stderr) evidence.push({ kind: 'stderr', ref: `stderr (last ${EXCERPT_MAX} characters)`, excerpt: tail(run.stderr) });
  return evidence;
}

function notRun(reason, reasonDetail, evidence = []) {
  return { status: 'could-not-measure', exitCode: null, signal: null, reason, reasonDetail: tail(reasonDetail), evidence };
}

/** Run a glob, regex or json-path check in this process and describe the ending. */
function executeInProcess(spec, kind, cwd) {
  const problem = specProblem({ ...spec, kind });
  if (problem) return notRun('invalid-spec', `${problem}.`);
  const out = runInProcess({ ...spec, kind, target: confineTarget(spec.target) }, cwd);
  const heuristic = spec.heuristic === true || out.heuristic === true;
  const ended = classifyExit({ code: out.overflow ? null : out.code, overflow: out.overflow === true, heuristic });
  const reasonDetail = ended.reason === 'exit-2' && out.why
    ? tail(`The ${kind} check could not measure its input: ${out.why}.`)
    : ended.reasonDetail;
  return {
    heuristic, status: ended.status, exitCode: ended.exitCode, signal: ended.signal, reason: ended.reason,
    ...(reasonDetail ? { reasonDetail } : {}), evidence: out.evidence,
  };
}

/** Decide what to do with the spec, run it if it is runnable, and describe the ending. */
async function execute(spec, opts, resolved) {
  const kind = spec.kind ?? 'script';
  if (!KINDS.includes(kind)) {
    return notRun('invalid-spec', `kind ${JSON.stringify(kind)} is not one of ${KINDS.join(', ')}; recorded as script.`);
  }
  if (IN_PROCESS_KINDS.includes(kind)) return executeInProcess(spec, kind, opts.cwd);
  if (resolved.invalid) return notRun('invalid-spec', `${resolved.invalid}.`);
  let isFile = false;
  try { isFile = fs.statSync(resolved.file).isFile(); } catch { /* reported below */ }
  if (!isFile) {
    return notRun('script-missing', `${resolved.target} is not a file under the plugin root.`, [{ kind: 'file', ref: resolved.target }]);
  }
  const run = await spawnCheck(resolved.file, resolved.args, opts);
  opts.onStdout?.(run.stdout);
  const ending = endingOf(run);
  // For a script that says when it is done: its 0 or 1 without that is a run ended from outside.
  if (opts.finished && !ending.signal && [0, 1].includes(ending.code) && !opts.finished(run.stdout, ending.code)) {
    return notRun('crash', 'The check ended without printing its verdict.', evidenceOf(resolved.target, resolved.args, run));
  }
  const heuristic = spec.heuristic === true || declaresHeuristic(run.stdout);
  const { status, exitCode, signal, reason, reasonDetail } = classifyExit({ ...ending, heuristic });
  return { heuristic, status, exitCode, signal, reason, ...(reasonDetail ? { reasonDetail } : {}), evidence: evidenceOf(resolved.target, resolved.args, run) };
}

/**
 * Run one check. `opts`: pluginDir (required), cwd (default pluginDir), timeoutMs, maxBuffer,
 * env, producedBy, now (an injectable clock returning a Date), onStdout (called with all a script
 * printed, for a caller that reads findings from it: the evidence keeps only the end), finished
 * (stdout, code): false makes a script's 0 or 1 a crash, for one that prints its verdict last.
 */
export async function runCheck(spec, opts = {}) {
  assertIds(spec, opts);
  const now = opts.now ?? (() => new Date());
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const resolved = resolveTarget(spec, opts.pluginDir);
  const kind = KINDS.includes(spec.kind ?? 'script') ? (spec.kind ?? 'script') : 'script';
  const started = now();
  const outcome = await execute(spec, {
    cwd: opts.cwd ?? opts.pluginDir, env: opts.env ?? process.env, timeoutMs, maxBuffer: opts.maxBuffer ?? DEFAULT_MAX_BUFFER,
    onStdout: opts.onStdout, finished: opts.finished,
  }, resolved);
  const finished = now();
  return {
    schema: SCHEMA_ID, producedBy: opts.producedBy ?? RUNNER_NAME, checkId: spec.checkId, plugin: spec.plugin,
    kind, target: resolved.target, args: resolved.args, heuristic: spec.heuristic === true, ...outcome,
    startedAt: started.toISOString(), finishedAt: finished.toISOString(),
    durationMs: Math.max(0, finished.getTime() - started.getTime()), timeoutMs,
    tool: { name: RUNNER_NAME, version: runnerVersion() },
    runtime: { node: process.version, platform: process.platform },
  };
}

/** Run a list of checks one after another; one result per spec, in order. */
export async function runChecks(specs, opts = {}) {
  const results = [];
  for (const spec of specs) results.push(await runCheck(spec, opts));
  return results;
}

/** Where writeCheckResult puts a result. */
export function resultPath(root, result, { wave = DEFAULT_WAVE } = {}) {
  if (typeof wave !== 'string' || !WAVE.test(wave)) throw new TypeError(`wave must match ${WAVE}, got ${JSON.stringify(wave)}`);
  return path.join(paths(root).blackboard, wave, `${result.plugin}.${result.checkId}.json`);
}

/** Validate against check-result.v1 and the cross-field rules, then write. Throws on any violation. */
export function writeCheckResult(root, result, { wave = DEFAULT_WAVE } = {}) {
  const file = resultPath(root, result, { wave });
  const loaded = loadSchema(SCHEMA_ID, path.join(HERE, '..', 'schemas'));
  const problems = [...validate(loaded.schema, result, { schemaDir: loaded.dir }), ...checkResultProblems(result)];
  if (problems.length) throw new Error(`refusing to write an invalid ${SCHEMA_ID}: ${problems.join('; ')}`);
  safeWrite(root, file, `${JSON.stringify(result, null, 2)}\n`);
  return file;
}
