/**
 * Where a paid run may start (pilot readiness, D35): in a container, in a virtual machine, or in a separate
 * account of the system, which holds the checkout, the pinned Claude Code and one credential, and nothing else
 * of the person. The first two are seen; the third is a statement of the person, checked against the name of
 * the account in use, and refused where that account is plainly somebody's own. What the home folder and the
 * environment hold is checked in all three. The home folder is the one the system has for the account: `HOME`
 * is only a variable, and pointing it at an empty folder does not make an account empty.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CREDENTIAL_VARS } from './harness.mjs';

const CONTAINERS = ['docker', 'podman', 'lxc', 'lxc-libvirt', 'systemd-nspawn', 'rkt', 'openvz', 'container-other'];
/** What `systemd-detect-virt` prints when nothing isolates. WSL is a container to it, and it sees the disks of Windows. */
const NOT_ISOLATED = ['', 'none', 'wsl'];

/** What a person's own account has and an account made for the pilot has not. */
const PERSONAL = ['.ssh', '.aws', '.azure', '.config/gcloud', '.config/gh', '.kube', '.docker/config.json', '.gnupg', '.gitconfig', '.netrc', '.npmrc', '.pypirc', '.git-credentials',
  '.claude.json', '.claude/.credentials.json', '.claude/settings.json', '.claude/plugins'];
const CREDENTIAL_NAME = /(?:_|^)(?:TOKEN|SECRET|PASSWORD|API_KEY|ACCESS_KEY|PRIVATE_KEY)$/i;

function answer(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 10_000, stdio: ['ignore', 'pipe', 'ignore'] });
  return r.error ? null : r.stdout;
}
/** An account the system does not know (a container started with a bare number) has no name and no home here. */
function account() {
  try { const { username, homedir } = os.userInfo(); return { user: username, home: homedir }; } catch { return { user: null, home: null }; }
}
const real = (dir) => { try { return fs.realpathSync(dir); } catch { return dir; } };
const visible = (dir) => { try { return fs.readdirSync(dir).some((name) => !name.startsWith('.') && name !== 'desktop.ini'); } catch (e) { return e.code !== 'ENOENT'; } };
export const thisComputer = () => ({ platform: process.platform, ...account(), envHome: os.homedir(), exists: fs.existsSync, holdsFiles: visible, run: answer });

/** Where a person keeps files. An account made for the pilot has nothing there. */
const PERSONAL_FOLDERS = ['Desktop', 'Documents', 'Downloads', 'Pictures', 'Movies', 'Videos', 'Music'];
const ADMINISTRATORS = ['admin', 'sudo', 'wheel', 'root'];

/** Why the account in use is not one made for the pilot; empty when nothing shows that it is somebody's own. */
function ownAccount({ user, home, platform, holdsFiles = visible, run }) {
  const groups = platform === 'win32' ? null : run('id', ['-Gn']);
  if (!groups?.trim()) return [`the groups of ${user} could not be read, so it is not known whether the account may administer this computer`];
  const admin = groups.trim().split(/\s+/).filter((g) => ADMINISTRATORS.includes(g));
  const used = PERSONAL_FOLDERS.filter((f) => holdsFiles(path.join(home, f)));
  return [...(admin.length ? [`${user} may administer this computer (${admin.join(', ')}): it is somebody's own account, not one made for the pilot`] : []),
    ...(used.length ? [`${user} keeps files in ${used.map((f) => `~/${f}`).join(', ')}: it is somebody's own account, not one made for the pilot`] : [])];
}

/** `{ kind, by }` when this is a container or a virtual machine and that can be seen, or null. */
export function placeOf({ platform, exists, run } = thisComputer()) {
  if (platform === 'darwin') return run('sysctl', ['-n', 'kern.hv_vmm_present'])?.trim() === '1' ? { kind: 'virtual machine', by: 'kern.hv_vmm_present' } : null;
  if (platform !== 'linux') return null;
  const mark = ['/.dockerenv', '/run/.containerenv'].find((f) => exists(f));
  if (mark) return { kind: 'container', by: mark };
  const virt = run('systemd-detect-virt', [])?.trim() ?? '';
  if (NOT_ISOLATED.includes(virt)) return null;
  return { kind: CONTAINERS.includes(virt) ? 'container' : 'virtual machine', by: `systemd-detect-virt: ${virt}` };
}

/** Why a paid run may not start in this place; empty means it may. It starts no `claude`. */
export function placeProblems({ separateAccount = null } = {}, { env = process.env, computer = thisComputer() } = {}) {
  if (!computer.user || !computer.home) return ['the system does not know this account, so its home folder could not be checked'];
  const out = [];
  if (real(computer.envHome) !== real(computer.home)) out.push(`HOME is ${computer.envHome}, and the home folder of ${computer.user} is ${computer.home}: start it with HOME as the system sets it`);
  if (separateAccount === computer.user) out.push(...ownAccount(computer));
  else if (separateAccount) out.push(`--separate-account: this runs as ${computer.user}, not as ${separateAccount}`);
  else if (!placeOf(computer)) out.push('it must run in a container, a virtual machine or a separate account of this computer, and neither of the first two was seen here. For an account made for the pilot, pass --separate-account <its name>');
  const personal = PERSONAL.filter((f) => computer.exists(path.join(computer.home, f)));
  if (personal.length) out.push(`the home folder must hold nothing of a person, and it has ${personal.map((f) => `~/${f}`).join(', ')}`);
  if (CREDENTIAL_VARS.filter((n) => env[n]).length !== 1) out.push(`exactly one of ${CREDENTIAL_VARS.join(' and ')} must be set`);
  const others = Object.keys(env).filter((n) => env[n] && CREDENTIAL_NAME.test(n) && !CREDENTIAL_VARS.includes(n)).sort();
  if (others.length) out.push(`the environment holds what looks like another credential: ${others.join(', ')}`);
  return out;
}

/** Whether the Claude Code that answers is the pinned one. `version` is what `claude --version` printed, undefined before it was asked. */
export function versionProblems(pinned, version) {
  if (!pinned) return ['--claude-version <x.y.z> is required: the version pinned for the run'];
  if (version === undefined) return [];
  const found = /^\d+\.\d+\.\d+/.exec(version ?? '')?.[0];
  if (!found) return ['claude did not say its version'];
  return found === pinned ? [] : [`claude is ${found}, not ${pinned}`];
}

/** What Claude Code sets in the shells it starts (https://code.claude.com/docs/en/env-vars, read 2026-12-31). The terminal of an editor can have the first. */
const SESSION_VARS = ['CLAUDECODE', 'CLAUDE_CODE_SESSION_ID', 'CLAUDE_CODE_CHILD_SESSION'];
export function shellProblems(env = process.env) {
  const set = SESSION_VARS.filter((n) => env[n]);
  return set.length ? [`${set.join(', ')} ${set.length === 1 ? 'is' : 'are'} set, so this shell belongs to a Claude Code session: start it from a clean shell`] : [];
}
