/**
 * The paths of Windows on every system, for tests of the rules that read them. Import it before the modules under test,
 * and those with `await import()`. They then get `path.win32`, `process.platform` says `win32`, and what they look up
 * on drive C: is looked up below DRIVE. On Windows itself nothing is replaced. Only looking up is covered, not writing.
 */
import fs from 'node:fs';
import * as modules from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { after } from 'node:test';

/** Is this Windows itself? */
export const real = process.platform === 'win32';
/** False where this Node cannot replace a module (before 22.15) and the system is not Windows. */
export const READY = real || typeof modules.registerHooks === 'function';
/** Set in a hook that a test starts with asWindows(): the folder of that test, which it removes itself. */
const GIVEN = process.env.WINDOWS_PATHS_TOP;
const TOP = GIVEN || fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'windows-paths-')));
if (!GIVEN) after(() => fs.rmSync(TOP, { recursive: true, force: true }));
/** The folder of the tests as Windows names it, and as this system does. */
export const WORK = real ? TOP : 'C:\\work';
export const HERE = real ? TOP : path.join(TOP, 'work');
fs.mkdirSync(HERE, { recursive: true });

const inside = (p) => (/^[A-Za-z]:(?:[\\/]|$)/.test(p) ? path.posix.join(/^c/i.test(p) ? TOP : `${TOP}/no-such-drive`, p.slice(2).replaceAll('\\', '/')) : p);
const outside = (p) => (p === TOP || p.startsWith(`${TOP}/`) ? `C:${p.slice(TOP.length).replaceAll('/', '\\') || '\\'}` : p);
const lookUp = (fn, answer = (x) => x) => (p, ...rest) => answer(fn(typeof p === 'string' ? inside(p) : p, ...rest));

/** Call it when the modules under test are loaded. */
export function startWindows() {
  if (real || !READY) return;
  for (const name of ['existsSync', 'lstatSync', 'openSync', 'readFileSync', 'readdirSync', 'statSync']) fs[name] = lookUp(fs[name]);
  fs.readlinkSync = lookUp(fs.readlinkSync, outside);
  fs.realpathSync = Object.assign(lookUp(fs.realpathSync, outside), { native: lookUp(fs.realpathSync.native, outside) });
  Object.defineProperty(process, 'platform', { value: 'win32' });
  process.cwd = () => WORK;
}

/** Options of askHook() that make the hook see the same Windows as the test. */
export const asWindows = (env = {}) => (real ? { env } : { flags: ['--import', import.meta.url], env: { ...env, WINDOWS_PATHS_TOP: TOP } });

if (!real && READY) {
  const names = Object.keys(path.win32).filter((n) => /^[a-z]\w*$/i.test(n)).join(', ');
  const source = `const paths = process.getBuiltinModule('node:path').win32; export default paths; export const { ${names} } = paths;`;
  const ours = (from) => from?.includes('/lib/') || from?.includes('/hooks/');
  modules.registerHooks({
    resolve: (name, context, next) => (name === 'node:path' && ours(context.parentURL) ? { url: 'windows:path', format: 'module', shortCircuit: true } : next(name, context)),
    load: (url, context, next) => (url === 'windows:path' ? { format: 'module', source, shortCircuit: true } : next(url, context)),
  });
}
if (GIVEN && !real) {
  // A hook has loaded its modules when it reads its input, and Node itself needs the paths of this system until then.
  const read = process.stdin[Symbol.asyncIterator];
  process.stdin[Symbol.asyncIterator] = function start() { startWindows(); return read.call(this); };
}
