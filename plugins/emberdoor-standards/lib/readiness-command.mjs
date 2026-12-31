/** What the three commands of the readiness set share: their arguments and the project they read. Node standard library only. */
import { isDay } from './catalogue.mjs';
import { readArgs } from './check-command.mjs';
import { withFlows } from './flows.mjs';
import { openProject } from './kernel.mjs';

export async function open(argv, { values = [], flags = [] } = {}) {
  const args = readArgs(argv, { flags, values: ['--on', '--from', '--plugins-dir', ...values] });
  if (args.paths.length) args.problems.push(`${args.paths[0]} is not expected`);
  for (const k of ['on', 'from']) if (args[k] !== undefined && !isDay(args[k])) args.problems.push(`--${k} needs a day as YYYY-MM-DD, not "${args[k]}"`);
  if (args.problems.length) throw new Error(args.problems.join('; '));
  const project = withFlows(await openProject({ root: args.root, on: args.on, from: args.from, pluginsDir: args['plugins-dir'] }));
  if (project.why) throw new Error(project.why);
  return { args, project };
}
