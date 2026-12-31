/**
 * The commands beside the questions. Those marked `outward` can open a connection and are in lib/outward/, which no
 * other file loads: until one of them is asked for, no network module is in the process.
 */
import fs from 'node:fs';
import { clean } from './query.mjs';
import { CouldNotMeasure } from './scope.mjs';

const web = () => import('./outward/web.mjs');
/** command: [module, function, least names, most names, options with a value, flags] */
export const MORE = Object.freeze({
  add: [web, 'add', 1, 1],
  'check-update': [web, 'checkUpdate', 0, 0],
});

function parse(argv, [, , least, most, values = [], flags = []]) {
  const args = [];
  const options = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const name = a.slice(2);
    if (a === '--') { args.push(...argv.slice(i + 1)); break; }
    if (a.startsWith('--') && ['root', ...values].includes(name)) {
      if (argv[i + 1] === undefined) throw new CouldNotMeasure(`${a} needs a value`);
      (options[name] ??= []).push(argv[i += 1]);
    } else if (a.startsWith('--') && flags.includes(name)) options[name] = true;
    else if (a.startsWith('-')) throw new CouldNotMeasure(`unknown option ${clean(a)}`);
    else args.push(a);
  }
  if (args.length < least || args.length > most) throw new CouldNotMeasure('wrong number of names; see: emberdoor graph help');
  for (const name of ['root', ...values]) if (options[name]?.length > 1) throw new CouldNotMeasure(`--${name} is given twice`);
  return { args, options: Object.fromEntries(Object.entries(options).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) };
}

/**
 * Runs one of them. `seam` is for tests alone: another answerer, home folder, address rule or program starter. No
 * option, variable or setting fills it, and neither command line passes one.
 */
export async function runMore(argv, { out, projectRoot, seam = {} }) {
  try {
    const row = MORE[argv[0]];
    const { args, options } = parse(argv.slice(1), row);
    const root = projectRoot(options.root);
    if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) throw new CouldNotMeasure('--root is not a folder');
    return await (await row[0]())[row[1]](root, args, options, { out: (s) => out(clean(s)), seam });
  } catch (err) {
    out(`could not measure: ${clean(err instanceof CouldNotMeasure ? err.message : err.code || err.message)}`);
    return 2;
  }
}
