/**
 * `emberdoor delivery <command>`: arguments in, one report out. Node standard library only.
 *
 *   run(args, { root, kernel, env, out, errOut, http }) -> exit code
 *
 * Exit codes: 0 complete, 1 something to fix, 2 could not measure (a wrong argument included: nothing
 * was looked at). With --json the standard output holds one JSON document and nothing else; its shape is
 * documented in references/json-output.md, because other programs read it.
 */
import { clean, cleanDeep } from './text.mjs';
import { check } from './check.mjs';
import { say } from './messages.mjs';
import { renderCheck } from './render.mjs';

export const USAGE = `emberdoor delivery: check the way to production that your own platforms run

  emberdoor delivery check [--online] [--plans] [--json]
        what is configured, what is missing, what your platform does not enforce and what costs money.
        Offline by default. --online asks your code platform with your own read-only credential;
        --plans adds what the vendors' plans offer

  Exit: 0 the file is complete, 1 something to fix, 2 could not measure
  The file is delivery.json (contract tenant.v1) in the project's state folder. Nothing is written.`;

const COMMANDS = { check: { flags: ['online', 'plans', 'json'], run: check, render: renderCheck } };

/** The flags of one command as options, or null when an argument is not known. */
function parse(command, args) {
  const names = args.map((a) => (a.startsWith('--') ? a.slice(2) : null));
  return names.every((n) => command.flags.includes(n)) ? Object.fromEntries(names.map((n) => [n, true])) : null;
}

export async function run(args, { root, kernel, env = process.env, out = console.log, errOut = console.error, http = {} }) {
  const [name, ...rest] = args;
  if (name === undefined || name === 'help' || name === '--help' || name === '-h') { out(USAGE); return 0; }
  const command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : null;
  const options = command ? parse(command, rest) : null;
  if (!options) { errOut(`Unknown argument.\n\n${USAGE}`); return 2; }
  let report;
  try {
    report = await command.run({ root, kernel, env, http }, options);
  } catch (err) {
    // A crash is never a finding: nothing was measured.
    const reason = say('unexpected-error', { detail: clean(err?.message ?? 'unknown', 300) });
    if (options.json) out(JSON.stringify({ command: name, format: 1, verdict: 'could-not-measure', exitCode: 2, reason }, null, 2));
    else errOut(`emberdoor delivery ${name}: ${reason.text} (exit 2)`);
    return 2;
  }
  out(options.json ? JSON.stringify(cleanDeep(report), null, 2) : command.render(report, options));
  return report.exitCode;
}
