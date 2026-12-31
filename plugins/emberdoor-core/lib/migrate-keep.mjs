/**
 * Where `migrate` keeps the former content of a file before it replaces it.
 *
 * Settings may hold tokens, so the copy never lies where git would offer it for a commit: first the
 * scratch folder of the project's state, which `init` tells git to ignore, then a folder beside the
 * person's own settings, when it is known which those are. git itself is asked each time. With no such
 * place the file is not changed.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { confined } from './install-record.mjs';
import { runGit } from './safe-git.mjs';
import { safeMkdir, safeWrite } from './safe-write.mjs';
import { hasState, stateBase } from './state-folders.mjs';

const FOLDER = 'before-migrate';

const upward = (dir) => (path.dirname(dir) === dir ? [dir] : [dir, ...upward(path.dirname(dir))]);
const there = (p) => fs.lstatSync(p, { throwIfNoEntry: false }) !== undefined;

/** Would git show a new file at `file`? Yes also when git cannot say and a repository is around it. */
export function gitWouldShow(file) {
  const dir = upward(path.dirname(file)).find((d) => fs.existsSync(d));
  if (!upward(dir).some((d) => there(path.join(d, '.git')))) return false;
  try {
    runGit(dir, ['check-ignore', '-q', '--', file]);
    return false;
  } catch { return true; }
}

/** The first free place git will not show for a copy of `file`, as { base, copy }, or null. */
export function keepingPlace({ root, userSettings }, file, base) {
  const own = userSettings && path.dirname(userSettings);
  const id = crypto.createHash('sha256').update(root).digest('hex').slice(0, 8);
  const name = path.relative(base, file).split(path.sep).join('--').replace(/^\.+/, '');
  const state = path.join(stateBase(root), 'scratch', FOLDER, name);
  const found = [
    ...(base === root && hasState(root) && confined(root, state).ok ? [{ base: root, copy: state }] : []),
    ...(own ? [{ base: own, copy: path.join(own, FOLDER, `${path.basename(root)}-${id}`, name) }] : []),
  ].find(({ copy }) => !gitWouldShow(copy));
  if (!found) return null;
  const numbered = (n) => (n === 1 ? found.copy : `${found.copy}-${n}`);
  let n = 1;
  while (there(numbered(n))) n += 1;
  return { base: found.base, copy: numbered(n) };
}

/** Write the former content there, readable by whoever could read the file and by nobody else. */
export function keep({ base, copy }, raw, mode) {
  if (gitWouldShow(copy)) throw new Error('git would show the copy of the former content');
  fs.mkdirSync(base, { recursive: true });
  safeMkdir(base, path.dirname(copy));
  safeWrite(base, copy, raw, { mode, verify: () => {} });
}
