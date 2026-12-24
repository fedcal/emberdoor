/**
 * Finds what is installed on this computer: Node.js, Claude Code, Emberdoor.
 *
 * It asks each program for its version and reads nothing else. It never opens a file that holds a
 * credential, and it never runs code that belongs to the project being looked at.
 */
import path from 'node:path';
import { searchDirectories } from './environment.mjs';

const VERSION_BUDGET_MS = 10_000;
const VERSION = /(\d{1,6}\.\d{1,6}\.\d{1,6})/;

const absent = () => ({ state: 'absent' });
const unknown = (reason) => ({ state: 'unknown', reason });

/** The first match of `names` along PATH, or null. `files.isFile` is injected so any system is testable. */
export async function findProgram(names, { searchPath, platform, files }) {
  const { join } = platform === 'win32' ? path.win32 : path.posix;
  for (const dir of searchDirectories(searchPath, platform)) {
    for (const name of names) {
      const candidate = join(dir, name);
      if (await files.isFile(candidate)) return candidate;
    }
  }
  return null;
}

async function askVersion(program, machine) {
  const result = await machine.run(program, ['--version'], { cwd: machine.home, env: machine.env, timeoutMs: VERSION_BUDGET_MS });
  const version = result.code === 0 ? VERSION.exec(result.stdout)?.[1] : null;
  return version ? { state: 'found', version, program } : unknown(result.reason ?? 'no-version');
}

export async function locateNode(machine) {
  const program = await findProgram([machine.platform === 'win32' ? 'node.exe' : 'node'], machine);
  return program ? askVersion(program, machine) : absent();
}

/**
 * On Windows an npm installation puts a `claude.cmd` on PATH. Starting a .cmd needs cmd.exe, whose
 * quoting rules this app stays away from: the version is read from the package next to it instead.
 */
export async function locateClaude(machine) {
  if (machine.platform !== 'win32') {
    const program = await findProgram(['claude'], machine);
    return program ? askVersion(program, machine) : absent();
  }
  const program = await findProgram(['claude.exe'], machine);
  if (program) return askVersion(program, machine);
  const shim = await findProgram(['claude.cmd'], machine);
  if (!shim) return absent();
  const manifest = path.win32.join(path.win32.dirname(shim), 'node_modules', '@anthropic-ai', 'claude-code', 'package.json');
  const version = VERSION.exec((await machine.files.readJson(manifest))?.version ?? '')?.[1];
  return version ? { state: 'found', version, program: null } : unknown('no-version');
}

function chooseInstall(list, project) {
  const mine = list.filter((p) => p && typeof p === 'object' && /^emberdoor-core@/.test(p.id ?? '') && typeof p.installPath === 'string');
  return mine.find((p) => p.projectPath === project) ?? mine.find((p) => p.enabled === true) ?? mine[0] ?? null;
}

/**
 * Asks Claude Code which plugins are installed. The answer names a directory; it is accepted only
 * inside Claude Code's own plugin directory, so a project cannot point the app at its own code.
 */
export async function locateEmberdoor(machine, claude, project) {
  if (claude.state !== 'found' || !claude.program) return unknown('no-claude');
  const result = await machine.run(claude.program, ['plugin', 'list', '--json'], { cwd: project, env: machine.env, timeoutMs: VERSION_BUDGET_MS });
  let list;
  try { list = JSON.parse(result.stdout); } catch { return unknown(result.reason ?? 'no-list'); }
  if (result.code !== 0 || !Array.isArray(list)) return unknown(result.reason ?? 'no-list');
  const install = chooseInstall(list, project);
  if (!install) return absent();
  const cli = await machine.files.resolveInside(machine.pluginsDirectory, path.join(install.installPath, 'bin', 'emberdoor.mjs'));
  if (!cli) return unknown('no-cli');
  const enabled = install.enabled === true || install.projectEnabled === true;
  return { state: 'found', version: VERSION.exec(install.version ?? '')?.[1] ?? '', enabled, cli };
}
