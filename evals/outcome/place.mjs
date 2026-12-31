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
import { SECRETS, holdsSecret } from '../../plugins/emberdoor-core/lib/secrets.mjs';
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
/**
 * Whether a person's file is in a folder, at any depth: 'files', 'empty' or 'closed' (it could not be read). Folders
 * inside folders are no files: macOS makes some by itself. A link is not followed, and counts as something.
 */
export function folderState(dir) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return e.code === 'ENOENT' ? 'empty' : 'closed'; }
  const seen = entries.filter((e) => !e.name.startsWith('.') && e.name !== 'desktop.ini');
  if (seen.some((e) => !e.isDirectory())) return 'files';
  let state = 'empty';
  for (const e of seen) {
    const inner = folderState(path.join(dir, e.name));
    if (inner === 'files') return 'files';
    if (inner === 'closed') state = 'closed';
  }
  return state;
}
const contents = (file) => { try { return fs.readFileSync(file, 'utf8'); } catch { return null; } };
export const thisComputer = () => ({ platform: process.platform, ...account(), envHome: os.homedir(), exists: fs.existsSync, folder: folderState, read: contents, run: answer });

/** An `.npmrc` that only says where programs go holds nothing of a person. Any other setting may be a login or a registry. */
const onlyPrefix = (text) => text.split(/\r?\n/).every((line) => /^\s*(?:[#;].*|prefix\s*=.*)?$/.test(line));

/** Names under which `.claude.json` keeps a login, a key, or a server of the person, which can hold one. */
const OF_A_PERSON = /oauth|token|secret|password|credential|api_?key|account|e-?mail|mcpservers|headers/i;
/** Does a text stand anywhere under such a name, or does any text have the shape of a credential? Numbers and yes or no are neither. */
function holdsLogin(value, under = false) {
  if (typeof value === 'string') return (under && value !== '') || SECRETS.some((s) => holdsSecret(s, value));
  if (value === null || typeof value !== 'object') return false;
  return Object.entries(value).some(([name, inner]) => holdsLogin(inner, under || OF_A_PERSON.test(name)));
}
/** What Claude Code writes at its first start, with no login, holds nothing of a person. null: it is not the file expected. */
function noLogin(text) {
  let value;
  try { value = JSON.parse(text); } catch { return null; }
  return value === null || typeof value !== 'object' || Array.isArray(value) ? null : !holdsLogin(value);
}
/** The files of PERSONAL that are read, because an account made for the pilot can have them too. Their content is never printed. */
const HARMLESS = { '.npmrc': onlyPrefix, '.claude.json': noLogin };

/** Where a person keeps files. An account made for the pilot has nothing there. */
const PERSONAL_FOLDERS = ['Desktop', 'Documents', 'Downloads', 'Pictures', 'Movies', 'Videos', 'Music'];
/** The last two give the whole computer to whoever is in them (https://docs.docker.com/engine/install/linux-postinstall/, https://canonical.com/lxd/docs/latest/explanation/security/, both read 2026-12-31). */
const ADMINISTRATORS = ['admin', 'sudo', 'wheel', 'root', 'docker', 'lxd'];

/** Why the account in use is not one made for the pilot; empty when nothing shows that it is somebody's own. */
function ownAccount({ user, home, platform, folder = folderState, run }) {
  const groups = platform === 'win32' ? null : run('id', ['-Gn']);
  if (!groups?.trim()) return [`the groups of ${user} could not be read, so it is not known whether the account may administer this computer`];
  const admin = groups.trim().split(/\s+/).filter((g) => ADMINISTRATORS.includes(g));
  const states = PERSONAL_FOLDERS.map((f) => [`~/${f}`, folder(path.join(home, f))]);
  const [used, closed] = ['files', 'closed'].map((state) => states.filter(([, s]) => s === state).map(([f]) => f));
  return [...(admin.length ? [`${user} may administer this computer (${admin.join(', ')}): it is somebody's own account, not one made for the pilot`] : []),
    ...(used.length ? [`${user} keeps files in ${used.join(', ')}: it is somebody's own account, not one made for the pilot`] : []),
    ...(closed.length ? [`${closed.join(', ')} could not be read, so it is not known whether ${user} keeps files there`] : [])];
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

/** What of a person the home folder has, by name, and what could not be read. */
function personalFiles({ home, exists, read = contents }) {
  const there = PERSONAL.filter((f) => exists(path.join(home, f)));
  const judged = there.map((f) => {
    if (!HARMLESS[f]) return [f, false];
    const text = read(path.join(home, f));
    return [f, text === null ? null : HARMLESS[f](text)];
  });
  const named = (answer) => judged.filter(([, harmless]) => harmless === answer).map(([f]) => `~/${f}`);
  return { personal: named(false), unread: named(null) };
}

/** Why a paid run may not start in this place; empty means it may. It starts no `claude`. */
export function placeProblems({ separateAccount = null } = {}, { env = process.env, computer = thisComputer() } = {}) {
  if (!computer.user || !computer.home) return ['the system does not know this account, so its home folder could not be checked'];
  const out = [];
  if (real(computer.envHome) !== real(computer.home)) out.push(`HOME is ${computer.envHome}, and the home folder of ${computer.user} is ${computer.home}: start it with HOME as the system sets it`);
  if (separateAccount === computer.user) out.push(...ownAccount(computer));
  else if (separateAccount) out.push(`--separate-account: this runs as ${computer.user}, not as ${separateAccount}`);
  else if (!placeOf(computer)) out.push('it must run in a container, a virtual machine or a separate account of this computer, and neither of the first two was seen here. For an account made for the pilot, pass --separate-account <its name>');
  const { personal, unread } = personalFiles(computer);
  if (personal.length) out.push(`the home folder must hold nothing of a person, and it has ${personal.join(', ')}`);
  if (unread.length) out.push(`${unread.join(', ')} could not be read, so it is not known whether a login is in it`);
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
