/**
 * `emberdoor document check <file>`: run the script, show what it says, and with --record keep a
 * check-result.v1 written by the kernel check runner. Names and text are never recorded.
 */
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runCheck, writeCheckResult, classifyExit, runnerVersion, RUNNER_NAME, DEFAULT_TIMEOUT_MS, DEFAULT_MAX_BUFFER } from '../checks.mjs';
import { finished } from './report.mjs';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPT = 'scripts/document-check.mjs';
const USAGE = 'usage: emberdoor document check <file> [--allow <class>] [--allow-name <name>] [--placeholder <text>] [--placeholders <file>] [--show] [--record]';

const stopped = (why) => `document check: could not measure: the run was stopped (${why}).\nThe file was not checked. Exit 2.`;

/** The check-result of a run that reached no verdict. */
function unfinished(spec, ending, startedAt, timeoutMs) {
  const finishedAt = new Date();
  return {
    schema: 'check-result.v1', producedBy: RUNNER_NAME, checkId: spec.checkId, plugin: spec.plugin,
    kind: spec.kind, target: spec.target, args: spec.args, heuristic: true,
    ...classifyExit(ending), evidence: [],
    startedAt: startedAt.toISOString(), finishedAt: finishedAt.toISOString(),
    durationMs: Math.max(0, finishedAt - startedAt), timeoutMs,
    tool: { name: RUNNER_NAME, version: runnerVersion() },
    runtime: { node: process.version, platform: process.platform },
  };
}

export async function documentCommand(argv, {
  root, script = path.join(PLUGIN, ...SCRIPT.split('/')), timeoutMs = DEFAULT_TIMEOUT_MS, log = console.log,
}) {
  const [sub, ...rest] = argv;
  if (sub !== 'check' || !rest.length) {
    console.error(USAGE);
    return 2;
  }
  const record = rest.includes('--record');
  // Paths are made absolute here: the runner starts the script inside the plugin folder.
  const args = rest.filter((a) => a !== '--record').map((a, i, list) => (
    list[i - 1] === '--placeholders' || (!a.startsWith('--') && !['--allow', '--allow-name', '--placeholder'].includes(list[i - 1])) ? path.resolve(a) : a));
  const spec = { plugin: 'emberdoor-core', checkId: 'document-check', kind: 'script', target: SCRIPT, args: args.filter((a) => a !== '--show'), heuristic: true };
  // Written before the run and replaced after it, so that a run that is stopped, or that stops
  // this process too, never leaves the result of an earlier file standing.
  const startedAt = new Date();
  if (record) writeCheckResult(root, unfinished(spec, { signal: null }, startedAt, timeoutMs));
  // stderr is kept back: a run that runs out of memory writes pages of it and no verdict.
  const shown = spawnSync(process.execPath, [script, ...args], { stdio: ['inherit', 'pipe', 'pipe'], encoding: 'utf8', maxBuffer: DEFAULT_MAX_BUFFER, timeout: timeoutMs, killSignal: 'SIGKILL' });
  process.stdout.write(shown.stdout ?? '');
  // A process that was ended from outside can leave exit 1 and no signal: 0 and 1 count only with the verdict printed.
  const noVerdict = [0, 1].includes(shown.status) && !finished(shown.stdout, shown.status);
  if (shown.signal || noVerdict || ![0, 1, 2].includes(shown.status)) {
    log(stopped(shown.signal ?? `exit ${shown.status}${noVerdict ? ' and no result' : ''}`));
    if (record) {
      const ending = { code: shown.status, signal: shown.signal, timedOut: shown.error?.code === 'ETIMEDOUT' };
      const without = noVerdict ? { status: 'could-not-measure', exitCode: null, reason: 'crash', reasonDetail: 'The check ended without printing its verdict.' } : {};
      log(`Recorded as could-not-measure: ${writeCheckResult(root, { ...unfinished(spec, ending, startedAt, timeoutMs), ...without })}`);
    }
    return 2;
  }
  process.stderr.write(shown.stderr);
  if (record) {
    const result = await runCheck(spec, { pluginDir: PLUGIN, finished });
    log(`Recorded as ${result.status}: ${writeCheckResult(root, result)}`);
    if (result.status === 'could-not-measure') return 2;
  }
  return shown.status;
}
