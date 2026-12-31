/**
 * Where a paid run may start (pilot readiness, D35): in a container, in a virtual machine, or in a separate
 * account of the system, which holds the checkout, the pinned Claude Code and one credential, and nothing else
 * of the person. The first two are seen; the third is a statement of the person, checked against the name of
 * the account in use. What the home folder and the environment hold is checked in all three.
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
const PERSONAL = ['.ssh', '.aws', '.azure', '.config/gcloud', '.config/gh', '.kube', '.docker/config.json', '.gnupg', '.netrc', '.npmrc', '.pypirc', '.git-credentials',
  '.claude.json', '.claude/.credentials.json', '.claude/settings.json', '.claude/plugins'];
const CREDENTIAL_NAME = /(?:_|^)(?:TOKEN|SECRET|PASSWORD|API_KEY|ACCESS_KEY|PRIVATE_KEY)$/i;

function answer(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 10_000, stdio: ['ignore', 'pipe', 'ignore'] });
  return r.error ? null : r.stdout;
}
const thisComputer = () => ({ platform: process.platform, user: os.userInfo().username, home: os.homedir(), exists: fs.existsSync, run: answer });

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

/** Why a paid run may not start in this place; empty means it may. `version` is what `claude --version` printed. */
export function placeProblems({ separateAccount = null, claudeVersion = null }, { env = process.env, version, computer = thisComputer() }) {
  const out = [];
  if (separateAccount && separateAccount !== computer.user) out.push(`--separate-account: this runs as ${computer.user}, not as ${separateAccount}`);
  else if (!separateAccount && !placeOf(computer)) out.push('it must run in a container, a virtual machine or a separate account of this computer, and neither of the first two was seen here. For an account made for the pilot, pass --separate-account <its name>');
  const personal = PERSONAL.filter((f) => computer.exists(path.join(computer.home, f)));
  if (personal.length) out.push(`the home folder must hold nothing of a person, and it has ${personal.map((f) => `~/${f}`).join(', ')}`);
  if (CREDENTIAL_VARS.filter((n) => env[n]).length !== 1) out.push(`exactly one of ${CREDENTIAL_VARS.join(' and ')} must be set`);
  const others = Object.keys(env).filter((n) => env[n] && CREDENTIAL_NAME.test(n) && !CREDENTIAL_VARS.includes(n)).sort();
  if (others.length) out.push(`the environment holds what looks like another credential: ${others.join(', ')}`);
  const found = /^\d+\.\d+\.\d+/.exec(version ?? '')?.[0];
  if (!claudeVersion) out.push('--claude-version <x.y.z> is required: the version pinned for the run');
  else if (!found) out.push('claude did not say its version');
  else if (found !== claudeVersion) out.push(`claude is ${found}, not ${claudeVersion}`);
  return out;
}

/** What Claude Code sets in the shells it starts (https://code.claude.com/docs/en/env-vars, read 2026-12-31). The terminal of an editor can have the first. */
const SESSION_VARS = ['CLAUDECODE', 'CLAUDE_CODE_SESSION_ID', 'CLAUDE_CODE_CHILD_SESSION'];
export function shellProblems(env = process.env) {
  const set = SESSION_VARS.filter((n) => env[n]);
  return set.length ? [`${set.join(', ')} ${set.length === 1 ? 'is' : 'are'} set, so this shell belongs to a Claude Code session: start it from a clean shell`] : [];
}
