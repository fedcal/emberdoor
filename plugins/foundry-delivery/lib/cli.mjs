/**
 * `foundry delivery <command>`: arguments in, one report out. Node standard library only.
 *
 *   run(args, { root, kernel, env, out, errOut, http }) -> exit code
 *
 * Exit codes of every command: 0 clean or done, 1 findings or refused, 2 could not measure (a wrong
 * argument included: nothing was looked at).
 * With --json the standard output holds one JSON document and nothing else; its shape is documented
 * in references/json-output.md, because other programs read it.
 */
import { cleanDeep } from './text.mjs';
import { check } from './check.mjs';
import { renderCheck } from './render.mjs';

export const USAGE = `foundry delivery — check and record a delivery that your own platforms run

  foundry delivery check [--online] [--json]
        what is configured, what is missing, what your plan does not enforce and what costs money.
        Offline by default; --online reads your forge with your own read-only token

  Exit: 0 clean, 1 findings or refused, 2 could not measure
  The file is .foundry/delivery.json (contract tenant.v1).`;

const COMMANDS = {
  check: { flags: ['--online'], run: (ctx, o) => check(ctx, { online: o.has('--online') }), render: renderCheck },
};

export async function run(args, { root, kernel, env = process.env, out = console.log, errOut = console.error, http = {} }) {
  const [name, ...rest] = args;
  if (name === undefined || name === 'help' || name === '--help' || name === '-h') { out(USAGE); return 0; }
  const command = Object.hasOwn(COMMANDS, name) ? COMMANDS[name] : null;
  const unknown = command ? rest.filter((a) => a !== '--json' && !command.flags.includes(a)) : [name];
  if (unknown.length) { errOut(`Unknown argument.\n\n${USAGE}`); return 2; }
  const report = await command.run({ root, kernel, env, http }, new Set(rest));
  out(rest.includes('--json') ? JSON.stringify(cleanDeep(report), null, 2) : command.render(report));
  return report.exitCode;
}
