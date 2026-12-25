/**
 * What the programs this app starts are allowed to see.
 *
 * An app opened from the Finder, the Dock or a Linux launcher does not get the PATH of the person's
 * terminal, so `node` and `claude` look absent when they are not. The PATH, and where Claude Code
 * keeps its files, are read from the login shell. Nothing else is taken from it, and the child programs get an allow-list of variables:
 * keys and tokens in this app's own environment are not passed on.
 */
import path from 'node:path';

const PASSED_ON = [
  'HOME', 'USER', 'LOGNAME', 'SHELL', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TMPDIR', 'TEMP', 'TMP', 'XDG_CONFIG_HOME', 'XDG_DATA_HOME',
  'USERPROFILE', 'USERNAME', 'HOMEDRIVE', 'HOMEPATH', 'PROGRAMFILES', 'PROGRAMFILES(X86)', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'SYSTEMROOT', 'SYSTEMDRIVE', 'WINDIR', 'COMSPEC', 'PATHEXT',
  'CLAUDE_CONFIG_DIR',
];
const MARK = '__emberdoor_path__';
const SHELL_BUDGET_MS = 5000;

/** The rules for paths of the system that is looked at, which in a test is not the one the test runs on. */
export const pathsOf = (platform) => (platform === 'win32' ? path.win32 : path.posix);

/** Reads a variable whatever its case: on Windows the name is `Path`. */
export function readVariable(env, name) {
  const key = Object.keys(env).find((k) => k.toUpperCase() === name.toUpperCase());
  return key === undefined ? undefined : env[key];
}

/** Asking Claude Code for its version and its plugins needs no request of its own beside: it is told to make none. */
const QUIET = { CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' };

/** Where Claude Code keeps its files, or null. One that is not absolute would be a folder of the project that is open. */
function claudeFolder(folder, platform) {
  const { isAbsolute } = pathsOf(platform);
  return folder && isAbsolute(folder) ? folder : null;
}

/** The PATH passed on has absolute directories only, and Windows is told not to look in the current folder. */
export function childEnvironment(env, searchPath, platform) {
  const kept = PASSED_ON.map((name) => [name, readVariable(env, name)]).filter(([name, value]) => value !== undefined && (name !== 'CLAUDE_CONFIG_DIR' || claudeFolder(value, platform)));
  const { delimiter } = pathsOf(platform);
  return { ...Object.fromEntries(kept), PATH: searchDirectories(searchPath, platform).join(delimiter), NoDefaultCurrentDirectoryInExePath: '1', ...QUIET };
}

/** Absolute directories only: an empty or relative entry would mean the current directory. */
export function searchDirectories(searchPath, platform) {
  const { isAbsolute, delimiter } = pathsOf(platform);
  return String(searchPath ?? '').split(delimiter).map((d) => d.replace(/^"|"$/g, '')).filter((d) => d && isAbsolute(d));
}

/**
 * `{ searchPath, claudeDirectory }` of the person's login shell; what the app itself has on Windows or when
 * the shell gives no answer.
 */
export async function readShell({ env, platform, home, run, signal }) {
  const own = { searchPath: readVariable(env, 'PATH') ?? '', claudeDirectory: claudeFolder(readVariable(env, 'CLAUDE_CONFIG_DIR'), platform) };
  const shell = env.SHELL;
  if (platform === 'win32' || !shell || !path.posix.isAbsolute(shell)) return own;
  // A constant command line. The shell is the person's own, from their own environment.
  const result = await run(shell, ['-l', '-i', '-c', `echo ${MARK}; /usr/bin/printenv PATH; echo ${MARK}; /usr/bin/printenv CLAUDE_CONFIG_DIR; echo ${MARK}`], {
    cwd: home, env: childEnvironment(env, own.searchPath, platform), timeoutMs: SHELL_BUDGET_MS, signal,
  });
  const [, searchPath, claudeDirectory] = (result.stdout ?? '').split(MARK).map((part) => part.trim());
  const oneLine = (text) => (text && !text.includes('\n') ? text : null);
  return { searchPath: oneLine(searchPath) ?? own.searchPath, claudeDirectory: claudeFolder(oneLine(claudeDirectory), platform) ?? own.claudeDirectory };
}
