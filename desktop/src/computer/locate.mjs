/**
 * Finds what is installed on this computer: Node.js, Claude Code, Emberdoor.
 *
 * It asks each program for its version and reads nothing else. It never opens a file that holds a
 * credential, and it never runs code that belongs to the project being looked at.
 */
import path from 'node:path';
import { pathsOf, searchDirectories } from './environment.mjs';
import { FORMER, MARKETPLACES, PRODUCT } from '../core/identity.mjs';
import { chooseInstall, isOnHere, stateOf } from '../core/plugin-state.mjs';

const VERSION_BUDGET_MS = 10_000;
const VERSION = /(\d{1,6}\.\d{1,6}\.\d{1,6})/;
/** The version of a plugin as Claude Code writes it: three numbers, and the commit for one that it follows. A trial version is not one of them. */
const PLUGIN_VERSION = /^(\d{1,6}\.\d{1,6}\.\d{1,6})(?:-[0-9a-f]{4,40})?$/;
const versionOf = ({ version }) => (typeof version === 'string' ? PLUGIN_VERSION.exec(version)?.[1] ?? '' : '');
/** Emberdoor's checks need this one or a later one. */
const OLDEST_NODE = 22;

const absent = () => ({ state: 'absent' });
const unknown = (reason) => ({ state: 'unknown', reason });

/** The first match of `names` along PATH, or null. `files.isFile` is injected so any system is testable. */
export async function findProgram(names, { searchPath, platform, files }) {
  const { join } = pathsOf(platform);
  for (const dir of searchDirectories(searchPath, platform)) {
    for (const name of names) {
      const candidate = join(dir, name);
      if (await files.isFile(candidate)) return candidate;
    }
  }
  return null;
}

/**
 * PATH without the folders of the opened project, which can come from anyone: a `gh`, a `node` or a `claude` in it is
 * not the person's. When the project is the home folder, or above it, the person's own programs are in it: nothing is left out.
 * A folder is looked at both as the system follows it and as `findProgram` joins it, because `..` after a link differs.
 */
export async function withoutProject(searchPath, { project, platform, home, files }) {
  if (!project || await files.isWithin(project, home)) return searchPath;
  const { delimiter, normalize } = pathsOf(platform);
  const folders = searchDirectories(searchPath, platform);
  const inside = await Promise.all(folders.map(async (folder) => await files.isWithin(project, folder) || files.isWithin(project, normalize(folder))));
  return folders.filter((_, i) => !inside[i]).join(delimiter);
}

/** When `machine.signal`, if there is one, is raised, nobody waits for the answer any more. */
async function askVersion(program, machine, { toEnd = false } = {}) {
  const result = await machine.run(program, ['--version'], { cwd: machine.home, env: machine.env, timeoutMs: VERSION_BUDGET_MS, signal: machine.signal, toEnd });
  const version = result.code === 0 ? VERSION.exec(result.stdout)?.[1] : null;
  return version ? { state: 'found', version, program } : unknown(result.reason ?? 'no-version');
}

/** No command of Claude Code is cut off: one that is while it renews its sign-in could sign the person out. */
const askClaude = (program, machine) => askVersion(program, machine, { toEnd: true });

export async function locateNode(machine) {
  const program = await findProgram([machine.platform === 'win32' ? 'node.exe' : 'node'], machine);
  if (!program) return absent();
  const node = await askVersion(program, machine);
  return node.state === 'found' && Number(node.version.split('.')[0]) < OLDEST_NODE ? { ...node, state: 'old' } : node;
}

/**
 * On Windows an npm installation puts a `claude.cmd` on PATH. Starting a .cmd needs cmd.exe, whose
 * quoting rules this app stays away from: the package beside it holds a real program, bin/claude.exe
 * (@anthropic-ai/claude-code 2.1.358, read 2026-12-24), which is started by its full path. An older
 * package without one gives only its version. Not tried on Windows yet.
 */
export async function locateClaude(machine) {
  if (machine.platform !== 'win32') {
    const program = await findProgram(['claude'], machine);
    return program ? askClaude(program, machine) : absent();
  }
  const program = await findProgram(['claude.exe'], machine);
  if (program) return askClaude(program, machine);
  const shim = await findProgram(['claude.cmd'], machine);
  if (!shim) return absent();
  const beside = (...names) => path.win32.join(path.win32.dirname(shim), 'node_modules', '@anthropic-ai', 'claude-code', ...names);
  if (await machine.files.isFile(beside('bin', 'claude.exe'))) return askClaude(beside('bin', 'claude.exe'), machine);
  const version = VERSION.exec((await machine.files.readJson(beside('package.json')))?.version ?? '')?.[1];
  return version ? { state: 'found', version, program: null } : unknown('no-version');
}

/**
 * The plugin under each name it has had, the present one first, with the marketplaces it can come from. The present
 * plugin is in the earlier marketplace too: Claude Code keeps the name a marketplace was added with, so that is where
 * an updated plugin stays. The earlier plugin was never in the present one, and that pair is not ours.
 */
const PLUGINS = Object.freeze([
  { plugin: PRODUCT.plugin, command: PRODUCT.command, former: false, marketplaces: MARKETPLACES },
  { plugin: FORMER.plugin, command: FORMER.command, former: true, marketplaces: [FORMER.marketplace] },
]);

/** The installation of a plugin that counts in this project, or null. Claude Code writes its id as `<plugin>@<marketplace>`. */
function installOf(list, isHere, { plugin, command, former, marketplaces }) {
  const start = `${plugin}@`;
  const mine = list.filter((p) => p && typeof p === 'object' && String(p.id ?? '').startsWith(start) && typeof p.installPath === 'string');
  const install = chooseInstall(mine, isHere);
  if (!install) return null;
  const marketplace = install.id.slice(start.length);
  return { install, plugin, command, former, marketplace, ours: marketplaces.includes(marketplace), enabled: isOnHere(install, isHere), elsewhere: stateOf(install, isHere) === 'elsewhere' };
}

/** Of the two names the one that is on and ours; so who is in the middle of the change is not told that it is off. */
function chooseName(list, isHere) {
  const found = PLUGINS.map((names) => installOf(list, isHere, names)).filter(Boolean);
  return found.find(({ enabled, ours }) => enabled && ours) ?? found[0] ?? null;
}

/** Answers whether the folder of an installation is the folder asked about, which can be written in more than one way. */
export async function hereIn(list, folder, files) {
  const named = [...new Set(list.map((one) => one?.projectPath).filter((one) => typeof one === 'string'))];
  const same = await Promise.all(named.map((one) => files.samePlace(one, folder)));
  const here = new Set(named.filter((_, i) => same[i]));
  return (one) => here.has(one);
}

/** Asks Claude Code which plugins are installed: how the program ended, and its `list`, or null when it gave none. It is not cut off (`askClaude`). */
export async function askForPlugins(machine, program, folder, signal) {
  const { code, reason, stdout } = await machine.run(program, ['plugin', 'list', '--json'], { cwd: folder, env: machine.env, timeoutMs: VERSION_BUDGET_MS, signal, toEnd: true });
  let list = null;
  try { list = JSON.parse(stdout); } catch { /* It is no list: null says so. */ }
  return { code, reason, list: code === 0 && Array.isArray(list) ? list : null };
}

/**
 * The answer of Claude Code names a directory; it is accepted only inside Claude Code's own plugin directory, so a
 * project cannot point the app at its own code.
 */
export async function locateEmberdoor(machine, claude, project) {
  if (claude.state !== 'found') return unknown(claude.reason === 'timeout' ? 'timeout' : 'no-claude');
  if (!claude.program) return unknown('cannot-ask');
  const { list, reason } = await askForPlugins(machine, claude.program, project);
  if (!list) return unknown(reason ?? 'no-list');
  const chosen = chooseName(list, await hereIn(list, project, machine.files));
  if (!chosen) return absent();
  const { install, command, ...known } = chosen;
  const cli = await machine.files.resolveInside(machine.pluginsDirectory, pathsOf(machine.platform).join(install.installPath, 'bin', `${command}.mjs`));
  if (!cli) return unknown('no-cli');
  return { state: 'found', version: versionOf(install), ...known, cli };
}
