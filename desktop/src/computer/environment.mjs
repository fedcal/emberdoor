/**
 * What the programs this app starts are allowed to see.
 *
 * An app opened from the Finder, the Dock or a Linux launcher does not get the PATH of the person's
 * terminal, so `node` and `claude` look absent when they are not. The PATH is read once from the
 * login shell. Nothing else is taken from it, and the child programs get an allow-list of variables:
 * keys and tokens in this app's own environment are not passed on.
 */
import path from 'node:path';

const PASSED_ON = [
  'HOME', 'USER', 'LOGNAME', 'SHELL', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TMPDIR', 'TEMP', 'TMP', 'XDG_CONFIG_HOME', 'XDG_DATA_HOME',
  'USERPROFILE', 'USERNAME', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'SYSTEMROOT', 'SYSTEMDRIVE', 'WINDIR', 'COMSPEC', 'PATHEXT',
  'CLAUDE_CONFIG_DIR',
];
const MARK = '__emberdoor_path__';
const SHELL_BUDGET_MS = 5000;

/** Reads a variable whatever its case: on Windows the name is `Path`. */
export function readVariable(env, name) {
  const key = Object.keys(env).find((k) => k.toUpperCase() === name.toUpperCase());
  return key === undefined ? undefined : env[key];
}

export function childEnvironment(env, searchPath) {
  const kept = PASSED_ON.map((name) => [name, readVariable(env, name)]).filter(([, value]) => value !== undefined);
  return { ...Object.fromEntries(kept), PATH: searchPath };
}

/** Absolute directories only: an empty or relative entry would mean the current directory. */
export function searchDirectories(searchPath, platform) {
  const { isAbsolute, delimiter } = platform === 'win32' ? path.win32 : path.posix;
  return String(searchPath ?? '').split(delimiter).map((d) => d.replace(/^"|"$/g, '')).filter((d) => d && isAbsolute(d));
}

/** The PATH of the person's login shell; the app's own PATH on Windows or when the shell gives none. */
export async function resolveSearchPath({ env, platform, home, run }) {
  const own = readVariable(env, 'PATH') ?? '';
  const shell = env.SHELL;
  if (platform === 'win32' || !shell || !path.posix.isAbsolute(shell)) return own;
  // A constant command line. The shell is the person's own, from their own environment.
  const result = await run(shell, ['-l', '-i', '-c', `echo ${MARK}; /usr/bin/printenv PATH; echo ${MARK}`], {
    cwd: home, env: childEnvironment(env, own), timeoutMs: SHELL_BUDGET_MS,
  });
  const found = result.stdout?.split(MARK)[1]?.trim();
  return found && !found.includes('\n') ? found : own;
}
