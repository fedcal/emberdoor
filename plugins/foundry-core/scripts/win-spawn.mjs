/**
 * Resolve how to launch a command portably. POSIX: the first one on PATH outside the current
 * directory (`findProgram`), so a project cannot supply it. Windows has no shebangs
 * and CreateProcess only runs real executables, so a bare "claude" is looked up along PATH x
 * PATHEXT by hand, and an npm-style `.cmd`/`.bat` shim (which Node >= 20.12 refuses to spawn
 * without a shell) is run through cmd.exe. Prompts are arbitrary text, so for a shim the prompt
 * goes to stdin instead of the command line; every remaining argument must be cmd-safe.
 *
 * Hardening on Windows:
 *  - only absolute `Path` entries are searched. An empty or relative entry (`.`, `bin`) would
 *    resolve against the current directory, so a `claude.cmd` planted in the working tree could
 *    run; and when nothing is found the plan throws ENOENT rather than handing a bare name to
 *    spawn, whose own lookup may also consult the current directory [UNVERIFIED: libuv
 *    behaviour from recall].
 *  - cmd.exe runs with `/d` (no AutoRun), `/v:off` (no delayed `!` expansion, whatever the
 *    registry says), `/s /c` (strip exactly the outer quotes of the command line).
 *  - every argument and the resolved path are refused, never escaped, when they contain a
 *    character cmd.exe or the child's argv parser could reinterpret: `"` `%` `!` `^` `&` `|`
 *    `<` `>`, a line break, or a trailing backslash (which would escape the closing quote).
 *  - cmd.exe itself comes from an absolute `ComSpec`, else `%SystemRoot%\System32\cmd.exe`.
 *
 * Pure: the platform, environment and filesystem probe are parameters, so Windows behaviour
 * is testable on any OS.
 */
import fs from 'node:fs';
import path from 'node:path';

const SHIM = /\.(cmd|bat)$/i;
const UNSAFE = /["%!^&|<>\r\n]/;

/** Env lookup that ignores case: on Windows the variable is `Path`, not `PATH`. */
export function envValue(env, name) {
  const key = Object.keys(env).find((k) => k.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : env[key];
}

/** Why `arg` cannot travel through a cmd.exe command line, or null when it can. */
export function cmdUnsafe(arg) {
  const s = String(arg);
  if (UNSAFE.test(s)) return 'contains a character cmd.exe interprets';
  if (s.endsWith('\\')) return 'ends in a backslash, which would escape the closing quote';
  return null;
}

/** Absolute `Path` entries only: an empty or relative entry means the current directory. */
function searchDirs(env) {
  return (envValue(env, 'PATH') || '').split(';')
    .map((d) => d.trim().replace(/^"|"$/g, ''))
    .filter((d) => d && path.win32.isAbsolute(d) && !/^[\\/](?![\\/])/.test(d));
}

export function resolveWindowsCommand(cmd, env, exists = fs.existsSync) {
  if (/[\\/:]/.test(cmd)) return null; // a bare name only; a path is never searched for
  const pathExt = (envValue(env, 'PATHEXT') || '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean);
  const hasExt = pathExt.some((e) => cmd.toLowerCase().endsWith(e.toLowerCase()));
  for (const dir of searchDirs(env)) {
    for (const name of hasExt ? [cmd] : pathExt.map((e) => cmd + e)) {
      const candidate = path.win32.join(dir, name);
      if (exists(candidate)) return candidate;
    }
  }
  return null;
}

function realOf(p) {
  try { return fs.realpathSync.native(p); } catch { return p; }
}

function runnable(file, win) {
  try {
    if (!fs.statSync(file).isFile()) return false;
    if (!win) fs.accessSync(file, fs.constants.X_OK);
    return true;
  } catch { return false; }
}

/**
 * Every program a bare `cmd` could start, in the order the system looks: `{ file, trusted, relative }`.
 * Windows looks in the current folder first, and there only `.com` and `.exe` start without a
 * shell. Not trusted: found through the current folder or a relative PATH entry, or really inside
 * `avoid`, the project. A project can carry a program; PATH alone must not start it.
 */
export function programsOnPath(cmd, { env = process.env, platform = process.platform, cwd = process.cwd(), avoid = cwd, exists } = {}) {
  const win = platform === 'win32';
  const impl = win ? path.win32 : path.posix;
  const there = exists || ((f) => runnable(f, win));
  const names = win && !/\.(com|exe)$/i.test(cmd) ? [`${cmd}.com`, `${cmd}.exe`] : [cmd];
  const listed = (envValue(env, 'PATH') ?? '').split(win ? ';' : ':');
  const entries = win ? ['.', ...listed.map((d) => d.trim().replace(/^"|"$/g, '')).filter(Boolean)] : listed.map((d) => d || '.');
  const project = realOf(avoid);
  return entries.flatMap((dir) => names.map((name) => ({ relative: !impl.isAbsolute(dir), file: impl.resolve(cwd, dir, name) })))
    .filter(({ file }) => there(file))
    .map(({ file, relative }) => {
      const rel = impl.relative(project, realOf(file));
      return { file, relative, trusted: !relative && (rel.split(impl.sep)[0] === '..' || impl.isAbsolute(rel)) };
    });
}

/** The absolute path of the first trusted `cmd`; throws ENOENT when there is none. */
export function findProgram(cmd, opts = {}) {
  const found = programsOnPath(cmd, opts).find((p) => p.trusted);
  if (!found) throw notFound(cmd);
  return found.file;
}

/** cmd.exe by absolute path, never by a bare name looked up from the current directory. */
function commandInterpreter(env) {
  const comspec = envValue(env, 'ComSpec');
  if (comspec && path.win32.isAbsolute(comspec) && !/^[\\/](?![\\/])/.test(comspec)) return comspec;
  const systemRoot = envValue(env, 'SystemRoot');
  if (systemRoot && path.win32.isAbsolute(systemRoot)) return path.win32.join(systemRoot, 'System32', 'cmd.exe');
  throw new Error('cannot locate cmd.exe: neither ComSpec nor SystemRoot is an absolute path');
}

function notFound(cmd) {
  const err = new Error(`the \`${cmd}\` CLI was not found on Path (the current directory and relative entries are never searched)`);
  err.code = 'ENOENT';
  return err;
}

/**
 * The command line is `cmd -p <prompt> ...flags`.
 * @returns {{command: string, args: string[], stdin: string|null, options: object}}
 * @throws ENOENT when the command is not on Path; an Error when an argument is not cmd-safe.
 */
export function planSpawn(cmd, prompt, flags, { platform = process.platform, env = process.env, exists } = {}) {
  const plain = { command: cmd, args: ['-p', prompt, ...flags], stdin: null, options: {} };
  if (platform !== 'win32') return env.PATH ? { ...plain, command: findProgram(cmd, { env, platform }) } : plain;

  const resolved = resolveWindowsCommand(cmd, env, exists);
  if (!resolved) throw notFound(cmd);
  if (!SHIM.test(resolved)) return { ...plain, command: resolved };

  for (const arg of [resolved, ...flags]) {
    const why = cmdUnsafe(arg);
    if (why) throw new Error(`argument cannot be passed safely through cmd.exe (${why}): ${JSON.stringify(arg)}`);
  }
  const line = [resolved, '-p', ...flags].map((s) => `"${s}"`).join(' ');
  return {
    command: commandInterpreter(env),
    args: ['/d', '/v:off', '/s', '/c', `"${line}"`],
    stdin: prompt,
    options: { windowsVerbatimArguments: true },
  };
}

/**
 * As planSpawn, for a fixed argument list and no prompt: the command line is `cmd ...args`.
 * Used for `claude --version` (lib/runtime-version.mjs). Same lookup and the same refusals.
 * @returns {{command: string, args: string[], stdin: null, options: object}}
 * @throws ENOENT when the command is not on Path; an Error when an argument is not cmd-safe.
 */
export function planCommand(cmd, args, { platform = process.platform, env = process.env, exists } = {}) {
  const plain = { command: cmd, args: [...args], stdin: null, options: {} };
  if (platform !== 'win32') return env.PATH ? { ...plain, command: findProgram(cmd, { env, platform }) } : plain;

  const resolved = resolveWindowsCommand(cmd, env, exists);
  if (!resolved) throw notFound(cmd);
  if (!SHIM.test(resolved)) return { ...plain, command: resolved };

  for (const arg of [resolved, ...args]) {
    const why = cmdUnsafe(arg);
    if (why) throw new Error(`argument cannot be passed safely through cmd.exe (${why}): ${JSON.stringify(arg)}`);
  }
  const line = [resolved, ...args].map((s) => `"${s}"`).join(' ');
  return {
    command: commandInterpreter(env),
    args: ['/d', '/v:off', '/s', '/c', `"${line}"`],
    stdin: null,
    options: { windowsVerbatimArguments: true },
  };
}
