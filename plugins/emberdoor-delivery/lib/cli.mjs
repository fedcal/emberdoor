/**
 * `emberdoor delivery <command>`: arguments in, one report out. Node standard library only.
 *
 *   run(args, { root, kernel, env, out, errOut, http }) -> exit code
 *
 * Exit codes of every command: 0 clean or done, 1 findings or refused, 2 could not measure (a wrong
 * argument included: nothing was looked at).
 * With --json the standard output holds one JSON document and nothing else; its shape is documented
 * in references/json-output.md, because other programs read it.
 */
import { clean, cleanDeep } from './text.mjs';
import { check } from './check.mjs';
import { reconcile } from './reconcile.mjs';
import { read } from './read.mjs';
import { status } from './status.mjs';
import { why } from './why.mjs';
import { verifyLedger } from './verify-ledger.mjs';
import { renderRead } from './render-read.mjs';
import { isRemoteName } from './record-git.mjs';
import { renderCheck, renderReconcile, renderStatus, renderVerify, renderWhy } from './render.mjs';

export const USAGE = `emberdoor delivery — check and record a delivery that your own platforms run

  emberdoor delivery check [--online] [--json]
        what is configured, what is missing, what your plan does not enforce and what costs money.
        Offline by default; --online reads your forge with your own read-only token
  emberdoor delivery read [<item or release>] [--repository <owner/name>] [--json]
        what your platform shows now: items, changes, checks, releases, environments. It only reads,
        through your own gh or the token your delivery file names, and writes nothing
  emberdoor delivery reconcile [--task <key>] [--release <id>] [--remote <name>] [--json]
        read the platforms, compute the state again, and add what is new to the record (a branch of
        your repository) and to the check on the commit. No platform can be read yet: exit 2
  emberdoor delivery status [<item or release>] [--fetch] [--remote <name>] [--json]
        the recorded state of every task and release, since when, and who acts next
  emberdoor delivery why <digest, commit, item or release> [--fetch] [--remote <name>] [--json]
        how it got where it is: each fact with its link, or missing
  emberdoor delivery verify-ledger [--fetch] [--remote <name>] [--json]
        whether the record is as it was written, and what that proves

  Exit: 0 clean, 1 findings or refused, 2 could not measure
  The file is .emberdoor/delivery.json (contract tenant.v1).`;

/** `flags` stand alone, `values` take the next argument, `key` is the one word a command may take. */
const COMMANDS = {
  check: { flags: ['online'], run: check, render: renderCheck },
  read: { values: ['repository'], key: 'optional', run: read, render: renderRead },
  reconcile: { values: ['task', 'release', 'remote'], run: reconcile, render: renderReconcile },
  status: { flags: ['fetch'], values: ['remote'], key: 'optional', run: status, render: renderStatus },
  why: { flags: ['fetch'], values: ['remote'], key: 'required', run: why, render: renderWhy },
  'verify-ledger': { flags: ['fetch'], values: ['remote'], run: verifyLedger, render: renderVerify },
};

/** The arguments of one command as options, or null when one of them is not known. */
function parse(command, args) {
  const options = {};
  for (let i = 0; i < args.length; i += 1) {
    const name = args[i].startsWith('--') ? args[i].slice(2) : null;
    if (name === 'json' || command.flags?.includes(name)) options[name] = true;
    else if (command.values?.includes(name) && args[i + 1] !== undefined && !args[i + 1].startsWith('-')) options[name] = args[i += 1];
    else if (name === null && command.key && options.key === undefined && args[i] !== '' && !args[i].startsWith('-')) options.key = args[i];
    else return null;
  }
  if (command.key === 'required' && options.key === undefined) return null;
  return options.remote === undefined || isRemoteName(options.remote) ? options : null;
}

export async function run(args, { root, kernel, env = process.env, out = console.log, errOut = console.error, http = {} }) {
  const [name, ...rest] = args;
  if (name === undefined || name === 'help' || name === '--help' || name === '-h') { out(USAGE); return 0; }
  const command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : null;
  const options = command ? parse(command, rest) : null;
  if (!options) { errOut(`Unknown argument.\n\n${USAGE}`); return 2; }
  const { json, ...asked } = options;
  let report;
  try {
    report = await command.run({ root, kernel, env, http }, asked);
  } catch (err) {
    // A crash is never a refusal: nothing was measured.
    const reason = clean(err?.message ?? 'unknown error', 300);
    if (json) out(JSON.stringify({ command: name, format: 1, verdict: 'could-not-measure', exitCode: 2, reason }, null, 2));
    else errOut(`emberdoor delivery ${name}: ${reason} (exit 2)`);
    return 2;
  }
  out(json ? JSON.stringify(cleanDeep(report), null, 2) : command.render(report));
  return report.exitCode;
}
