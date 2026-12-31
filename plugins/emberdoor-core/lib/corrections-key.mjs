/**
 * The key that marks a session as seen by this computer (lib/corrections.mjs, `markOf`).
 *
 * It lives in the person's Claude Code folder, never in a project: whoever could bring a key could bring
 * sessions that count. So a relative CLAUDE_CONFIG_DIR, which leads into the folder the hook runs in, is not
 * followed. A `.gitignore` beside the key keeps it out of a settings folder that is kept in git.
 *
 * Reading (`keyStatus`) makes nothing. Only `makeKey` writes, and only a new correction calls it. A key that
 * cannot be read is never replaced: it may be readable again tomorrow, with all it counted.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { relativeSetting } from './renamed-rules.mjs';
import { runGit } from './safe-git.mjs';
import { isPlain } from './safe-write.mjs';

const KEY_BYTES = 32;

/** The person's own folder, outside every project. lib/unattended/store.mjs keeps its permissions there too. */
export function keyFolder(env = process.env) {
  const claude = env.CLAUDE_CONFIG_DIR && !relativeSetting(env) ? env.CLAUDE_CONFIG_DIR : path.join(os.homedir(), '.claude');
  if (!path.isAbsolute(claude)) throw new Error('this account has no home folder');
  return path.join(claude, 'emberdoor');
}

const there = (file) => { try { return fs.lstatSync(file); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };

/** Throws what would stop a first key: the nearest folder that exists must be a folder one may write in. */
function checkRoom(dir) {
  let at = dir;
  while (!there(at) && path.dirname(at) !== at) at = path.dirname(at);
  if (!fs.statSync(at).isDirectory()) throw new Error(`${at} is not a folder`);
  fs.accessSync(at, fs.constants.W_OK);
}

/**
 * The key as it is now. Creates and changes nothing.
 * @returns {{ status: 'ok'|'absent'|'short'|'could-not-measure', key: Buffer|null, file: string, reason?: string, ignored: boolean }}
 *   `short`: its bytes are lost, as after a write cut short, so nothing it marked can count again. `ignored`: a `.gitignore` is beside it, or no key is there.
 */
export function keyStatus() {
  let file = 'corrections.key';
  const answer = (status, rest = {}) => ({ status, key: null, file, ignored: true, ...rest });
  try {
    const dir = keyFolder();
    file = path.join(dir, 'corrections.key');
    let found;
    try { found = there(file); } catch (e) { if (e.code !== 'ENOTDIR') throw e; found = null; } // checkRoom names the folder
    if (!found) { checkRoom(dir); return answer('absent'); }
    const ignored = Boolean(there(path.join(dir, '.gitignore')));
    if (found.isSymbolicLink() && !fs.existsSync(file)) return answer('could-not-measure', { ignored, reason: `${file} is a link that leads nowhere` });
    fs.statSync(file);
    if (!isPlain(file)) return answer('could-not-measure', { ignored, reason: `${file} is not a regular file` });
    const key = fs.readFileSync(file);
    if (key.length < KEY_BYTES) return answer('short', { ignored, reason: `${file} is too short to be a key` });
    return answer('ok', { ignored, key });
  } catch (e) {
    return answer('could-not-measure', { reason: `${file} cannot be read or made (${e.code ?? e.message})` });
  }
}

const upward = (dir) => (path.dirname(dir) === dir ? [dir] : [dir, ...upward(path.dirname(dir))]);

/**
 * Does git track the key? Then a `.gitignore` does nothing for it, and a new key goes into the next commit. Asked of
 * the place it really is in, also when it was deleted. A repository kept elsewhere (`--work-tree`) is not seen.
 * @returns {{ tracked: 'yes'|'no'|'unknown', dir: string, name: string }}
 */
export function keyInGit(file) {
  const dir = upward(path.dirname(file)).find((d) => fs.existsSync(d)) ?? path.dirname(file);
  const answer = (tracked, at = path.join(dir, path.relative(dir, file))) => ({ tracked, dir: path.dirname(at), name: path.basename(at) });
  if (!path.isAbsolute(file)) return answer('no');
  try {
    const at = fs.existsSync(file) ? fs.realpathSync.native(file) : path.join(fs.realpathSync.native(dir), path.relative(dir, file));
    const from = upward(path.dirname(at)).find((d) => fs.existsSync(d));
    if (!upward(from).some((d) => fs.existsSync(path.join(d, '.git')))) return answer('no', at);
    try { runGit(from, ['ls-files', '--error-unmatch', '--', path.relative(from, at)]); return answer('yes', at); } catch (e) { return answer(e.status === 1 ? 'no' : 'unknown', at); }
  } catch { return answer('unknown'); }
}

/** Whole or not at all: another session may read it at this moment. Without `over`, a key that is there stays. */
function writeKey(file, over) {
  const tmp = `${file}.${crypto.randomUUID()}.tmp`;
  try {
    fs.writeFileSync(tmp, crypto.randomBytes(KEY_BYTES), { flag: 'wx', mode: 0o600 });
    if (over) fs.renameSync(tmp, file);
    else fs.linkSync(tmp, file); // fails when the name is taken, also by a link
  } finally { fs.rmSync(tmp, { force: true }); }
}

export function writeIgnore(dir) {
  try { fs.writeFileSync(path.join(dir, '.gitignore'), '*\n', { flag: 'wx' }); } catch (e) { if (e.code !== 'EEXIST') throw e; }
}

/**
 * The key for a new correction. A `.gitignore` is put beside a key that has none. With `create`, a missing key is
 * made and one cut short is replaced. What it could not do is in the answer, which is read again from the disk.
 */
export function makeKey({ create }) {
  const now = keyStatus();
  const missing = now.status === 'absent' || now.status === 'short';
  if (now.ignored && !(create && missing)) return now;
  const dir = path.dirname(now.file);
  try {
    if (create && missing) fs.mkdirSync(dir, { recursive: true });
    writeIgnore(dir); // first: the key is never there without it
    if (create && missing) {
      try { writeKey(now.file, now.status === 'short'); } catch (e) {
        if (e.code === 'EEXIST') return keyStatus(); // another session was faster
        if (now.status === 'short') throw e;
        // A disk without hard links.
        try { fs.writeFileSync(now.file, crypto.randomBytes(KEY_BYTES), { flag: 'wx', mode: 0o600 }); } catch (again) { if (again.code !== 'EEXIST') throw again; }
      }
    }
  } catch (e) {
    if (!missing) return now; // the key itself works; doctor names the missing .gitignore
    return { ...now, status: 'could-not-measure', reason: `${now.file} could not be made (${e.code ?? e.message})` };
  }
  return keyStatus();
}
