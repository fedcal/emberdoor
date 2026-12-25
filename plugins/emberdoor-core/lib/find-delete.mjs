/**
 * The files that `find … -delete` deletes, as targets of a write. `find a -name b -delete` deletes `a` and
 * `a/b`, as `rm a a/b` does; from the present folder also the settings files and the workflows that `b` can be.
 * Node standard library only.
 */
import { refuseTooLarge, step } from './judge-budget.mjs';
import { STATE_DIRS } from './names.mjs';

const FIND_NAME = /^-i?(?:name|path|wholename)$/;
const HERE = /^(?:\.{1,2}|~|\$PWD|\$\{PWD\}|)\/*$/;
const WORKFLOWS = /(?:\.ya?ml|\*)$/;
/** Folders times names: past it the command is too large to judge. */
const MAX_FOUND = 1000;

/**
 * @param {string[]} args
 * @param {(name: string) => string[]} settingsLike the settings files that a name with patterns can be
 */
export function deletedByFind(args, settingsLike) {
  step(args.length);
  const first = args.findIndex((a) => /^[-(!]/.test(a) && !/^-[HLP]$/.test(a));
  const named = args.slice(0, first).filter((a) => !/^-[HLP]$/.test(a));
  const roots = named.length ? named : ['.'];
  const names = args.filter((a, i) => FIND_NAME.test(args[i - 1] ?? '') && !/^(?:!|-not)$/.test(args[i - 2] ?? ''));
  if (roots.length * names.length > MAX_FOUND) refuseTooLarge();
  const belowHere = (name) => [
    ...STATE_DIRS.flatMap((dir) => settingsLike(name).map((file) => `${dir}/${file}`)),
    ...(WORKFLOWS.test(name) ? [`.github/workflows/${name}`] : []),
  ];
  const below = (root, name) => [name, ...(HERE.test(root) ? belowHere(name) : [])].map((found) => `${root}/${found}`);
  return [...named, ...roots.flatMap((root) => names.flatMap((name) => (name.includes('/') ? [name] : below(root, name))))];
}
