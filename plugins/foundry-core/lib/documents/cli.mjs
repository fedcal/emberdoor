/**
 * `foundry document check <file>`: run the script, show what it says, and with --record keep a
 * check-result.v1 written by the kernel check runner. Names and text are never recorded.
 */
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runCheck, writeCheckResult, DEFAULT_TIMEOUT_MS } from '../checks.mjs';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPT = 'scripts/document-check.mjs';
const USAGE = 'usage: foundry document check <file> [--allow <class>] [--allow-name <name>] [--placeholder <text>] [--placeholders <file>] [--show] [--record]';

const stopped = (why) => `document check: could not measure: the run was stopped (${why}).\nThe file was not checked. Exit 2.`;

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
  // stderr is kept back: a run that runs out of memory writes pages of it and no verdict.
  const shown = spawnSync(process.execPath, [script, ...args], { stdio: ['inherit', 'inherit', 'pipe'], timeout: timeoutMs, killSignal: 'SIGKILL' });
  if (shown.signal || ![0, 1, 2].includes(shown.status)) {
    log(stopped(shown.signal ?? `exit ${shown.status}`));
    return 2;
  }
  process.stderr.write(shown.stderr);
  const code = shown.status;
  if (record) {
    const spec = { plugin: 'foundry-core', checkId: 'document-check', kind: 'script', target: SCRIPT, args: args.filter((a) => a !== '--show'), heuristic: true };
    const result = await runCheck(spec, { pluginDir: PLUGIN });
    console.log(`Recorded as ${result.status}: ${writeCheckResult(root, result)}`);
  }
  return code;
}
