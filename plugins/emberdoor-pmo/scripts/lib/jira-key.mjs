/**
 * Finds the value of a key from its name, and takes it out of whatever is about to be printed.
 *
 * A name is one of two kinds:
 *   store:<name>  the system's own store of credentials, read with the system's own tool.
 *                 macOS: `security add-generic-password -s <name> -a <email> -w`, with -w last, asks for the value unseen.
 *                 Linux: `secret-tool store --label=<name> service <name>` does the same.
 *                 Windows: no way is chosen yet, so this kind is refused there and the answer says so.
 *   env:<NAME>    a variable of this program or, where it has none, of the person's login shell. On Windows only the first.
 *
 * Only the name is ever an argument of another program. The value comes back through a pipe.
 */
import path from 'node:path';
import { spawn } from 'node:child_process';

/** No name can begin with a dash or hold a character that a shell reads. */
export const KEY_NAME = /^(?:store:[A-Za-z0-9][A-Za-z0-9._-]{0,99}|env:[A-Za-z_][A-Za-z0-9_]{0,99})$/;

const VALUE = /^[\x21-\x7e]{8,4096}$/;
const MARK = '__emberdoor_key__';
const MAX_OUTPUT = 64 * 1024;
/** The system may be asking the person to unlock the store. */
const STORE_MS = 60_000;
const SHELL_MS = 10_000;
/** A program left behind by a profile may hold the pipe open after the shell has ended. */
const AFTER_EXIT_MS = 200;
const NOT_FOUND_ON_MACOS = 44;

const STORES = {
  darwin: { file: '/usr/bin/security', args: (name) => ['find-generic-password', '-s', name, '-w'], absent: (code) => code === NOT_FOUND_ON_MACOS },
  // This tool has one code for "not there" and for "could not look".
  linux: { file: '/usr/bin/secret-tool', args: (name) => ['lookup', 'service', name], absent: () => true },
};

const no = (reason, detail) => ({ ok: false, reason, detail });
const checked = (text) => {
  const value = text.replace(/\r?\n$/, '');
  return VALUE.test(value) ? { ok: true, value } : no('not-signed-in', 'key-malformed');
};

/**
 * Starts one program without a shell of ours, with nothing to read. Never rejects. `code` is null when it did not finish,
 * `missing` is true when it is not there. What it prints on its error channel is dropped unread. `alone` gives it a session of
 * its own, so that a login shell cannot stop on the terminal and everything it started ends with it.
 */
export function run(file, args, { env, timeoutMs, alone = false }) {
  return new Promise((resolve) => {
    const child = spawn(file, args, { env, detached: alone, shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    const parts = [];
    const end = () => {
      try { if (alone) process.kill(-child.pid, 'SIGKILL'); else child.kill('SIGKILL'); } catch { /* it has ended already */ }
    };
    const finish = (code, missing = false) => {
      clearTimeout(timer);
      child.stdout?.destroy();
      resolve({ code, missing, stdout: Buffer.concat(parts).toString('utf8') });
    };
    const timer = setTimeout(() => { end(); finish(null); }, timeoutMs);
    child.stdout?.on('data', (part) => {
      parts.push(part);
      if (parts.reduce((sum, p) => sum + p.length, 0) > MAX_OUTPUT) { end(); finish(null); }
    });
    child.on('error', (error) => finish(null, error.code === 'ENOENT'));
    child.on('exit', (code) => setTimeout(() => finish(code), AFTER_EXIT_MS));
    child.on('close', (code) => finish(code));
  });
}

async function fromStore(name, { platform, env, run: start }) {
  const store = STORES[platform];
  if (!store) return no('not-signed-in', 'store-not-supported');
  const { code, missing, stdout } = await start(store.file, store.args(name), { env, timeoutMs: STORE_MS });
  if (missing) return no('program-missing', 'store-tool-missing');
  if (code === null) return no('not-signed-in', 'store-no-answer');
  if (code !== 0) return no('not-signed-in', store.absent(code) ? 'key-not-found' : 'store-refused');
  return stdout.trim() ? checked(stdout) : no('not-signed-in', 'key-not-found');
}

async function fromVariable(name, { platform, env, run: start }) {
  if (env[name]) return checked(env[name]);
  const shell = env.SHELL;
  if (platform === 'win32' || !shell || !path.posix.isAbsolute(shell)) return no('not-signed-in', 'key-not-found');
  // `name` has passed KEY_NAME. printenv prints the value into the pipe: it is in no argument.
  const line = `echo ${MARK}; /usr/bin/printenv ${name}; echo ${MARK}`;
  const { stdout } = await start(shell, ['-l', '-i', '-c', line], { env, timeoutMs: SHELL_MS, alone: true });
  const [, value, end] = stdout.split(MARK);
  if (end === undefined) return no('not-signed-in', 'shell-no-answer');
  return value.trim() ? checked(value.trim()) : no('not-signed-in', 'key-not-found');
}

/** `{ ok: true, value }`, or `{ ok: false, reason, detail }`. Never throws, and no failure holds anything that was read. */
export async function readKey(name, { platform = process.platform, env = process.env, run: start = run } = {}) {
  if (!KEY_NAME.test(name)) return no('not-allowed', 'bad-input');
  const [kind, rest] = [name.slice(0, name.indexOf(':')), name.slice(name.indexOf(':') + 1)];
  const how = { platform, env, run: start };
  try {
    return await (kind === 'store' ? fromStore(rest, how) : fromVariable(rest, how));
  } catch {
    return no('not-signed-in', 'store-no-answer');
  }
}

export const authorization = (email, key) => `Basic ${Buffer.from(`${email}:${key}`).toString('base64')}`;

/** A copy of `value` with the key taken out of every text, also in the forms in which a server could send it back. */
export function withoutKey(value, email, key) {
  const forms = [authorization(email, key).slice('Basic '.length), Buffer.from(key).toString('base64'), key, encodeURIComponent(key)];
  const clean = (v) => {
    if (typeof v === 'string') return forms.reduce((text, form) => text.replaceAll(form, '[key removed]'), v);
    if (Array.isArray(v)) return v.map(clean);
    return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [clean(k), clean(x)])) : v;
  };
  return clean(value);
}
