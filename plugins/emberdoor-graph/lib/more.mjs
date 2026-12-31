/**
 * The commands beside the questions. Those marked `outward` can open a connection and are in lib/outward/, which no
 * other file loads: until one of them is asked for, no network module is in the process.
 */
import fs from 'node:fs';
import { clean } from './query.mjs';
import { CouldNotMeasure } from './scope.mjs';

const web = () => import('./outward/web.mjs');
const programs = () => import('./outward/programs.mjs');
const local = () => import('./local-files.mjs');
/** command: [module, function, least names, most names, options with a value, flags] */
export const MORE = Object.freeze({
  // may open a connection, or start a program that does
  add: [web, 'add', 1, 1],
  'check-update': [web, 'checkUpdate', 0, 0],
  read: [() => import('./outward/model.mjs'), 'read', 1, 20],
  push: [() => import('./outward/push.mjs'), 'push', 1, 1, [], ['titles']],
  schema: [programs, 'schema', 0, 0],
  'export-shortcut': [programs, 'exportShortcut', 1, 1],
  clone: [programs, 'clone', 2, 2, ['branch']],
  transcribe: [programs, 'transcribe', 1, 1, ['model']],
  // never do
  revoke: [() => import('./outward/consent.mjs'), 'revoke', 0, 1],
  cypher: [() => import('./notes.mjs'), 'cypher', 0, 0, ['name'], ['titles']],
  vault: [() => import('./notes.mjs'), 'vault', 1, 1],
  together: [() => import('./together.mjs'), 'together', 2, 20, ['every'], ['watch']],
  save: [() => import('./saved.mjs'), 'save', 0, 0, ['question', 'answer', 'file', 'result']],
  lessons: [() => import('./saved.mjs'), 'lessons', 0, 0],
  instructions: [local, 'instructions', 0, 0, [], ['remove']],
  tools: [local, 'find', 1, 2, [], ['break-system-packages']],
  'merge-driver': [local, 'mergeDriver', 0, 0, [], ['remove']],
  'merge-files': [local, 'mergeFiles', 3, 3],
  'hook-check': [() => import('./more.mjs'), 'hookCheck', 0, 0],
});
export const LOCAL_ONLY = Object.freeze(['revoke', 'cypher', 'vault', 'together', 'save', 'lessons', 'instructions', 'merge-driver', 'merge-files', 'hook-check']);

export function hookCheck(root, args, options, { out }) {
  out('hook-check does nothing: it is here so that a script written for another tool does not fail');
  return 0;
}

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
    const asked = MORE[argv[0]];
    const { args, options } = parse(argv.slice(1), asked);
    // `tools find` looks at this machine; `tools install` starts a program that connects.
    const row = argv[0] === 'tools' && args[0] === 'install' ? [programs, 'install'] : asked;
    const root = projectRoot(options.root);
    if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) throw new CouldNotMeasure('--root is not a folder');
    return await (await row[0]())[row[1]](root, args, options, { out: (s) => out(clean(s)), seam });
  } catch (err) {
    out(`could not measure: ${clean(err instanceof CouldNotMeasure ? err.message : err.code || err.message)}`);
    return 2;
  }
}
