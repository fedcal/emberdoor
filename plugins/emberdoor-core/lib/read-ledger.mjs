/**
 * Read ledger for the read-before-write gate (ROADMAP M08) — Node stdlib only.
 *
 * `track-read.mjs` appends one line per file the session has read (or successfully written);
 * `guard-write.mjs` asks whether a file is on that list. A line is the sha256 of the file's
 * normalised absolute path and nothing else: no content, no plaintext path. The ledger lives at
 * `.emberdoor/scratch/<session>/read-ledger.txt`, which `emberdoor init` gitignores.
 *
 * Append-only on purpose. Parallel Read calls fire parallel PostToolUse hooks; a
 * read-modify-write JSON file would lose updates, and a lost update here is a false escalation.
 * A duplicate line is harmless.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { projectRoot, emberdoorInitialised } from './emberdoor.mjs';
import { stateBase } from './state-folders.mjs';

const LEDGER_NAME = 'read-ledger.txt';
const SAFE_SESSION = /^[A-Za-z0-9_-]{1,128}$/;
const KEY_VERSION = 'v1';

/**
 * A directory name for a session id, or null when there is no usable id.
 * Claude Code sends UUIDs, which pass through as they are. Anything else — a separator, `..`,
 * an over-long value — is hashed, so a hostile id can never name a path outside scratch.
 */
export function sessionDirName(sessionId) {
  const id = typeof sessionId === 'string' ? sessionId.trim() : '';
  if (!id) return null;
  if (SAFE_SESSION.test(id)) return id;
  return `sid-${crypto.createHash('sha256').update(id).digest('hex').slice(0, 32)}`;
}

/**
 * The normalised absolute form of `file`, resolved against `root`.
 *
 * On Windows the separators become `/` and the whole path is lower-cased: NTFS is
 * case-insensitive and `C:\` and `c:\` are the same drive, so `Read C:\Repo\a.ts` must satisfy
 * `Write c:/repo/a.ts`. On the native platform an existing path is also passed through
 * realpath, so a symlinked directory (macOS `/var` -> `/private/var`) cannot split one file
 * into two keys. `platform` is injectable so the win32 rules are testable on any runner.
 */
export function normalisePath(file, root, { platform = process.platform } = {}) {
  const win = platform === 'win32';
  const impl = win ? path.win32 : path.posix;
  const native = platform === process.platform;
  let abs = impl.resolve(root || '.', String(file));
  if (native) {
    try { abs = fs.realpathSync.native(abs); } catch { /* a file that does not exist yet keeps its resolved form */ }
  }
  return win ? abs.replace(/\\/g, '/').toLowerCase() : abs;
}

/** The ledger line for a file: sha256 of its normalised path. */
export function ledgerKey(file, root, opts = {}) {
  return crypto.createHash('sha256').update(`${KEY_VERSION}:${normalisePath(file, root, opts)}`).digest('hex');
}

/** Where a session's ledger lives, or null when the session id is unusable. */
export function ledgerFile(root, sessionId) {
  const dir = sessionDirName(sessionId);
  if (!dir) return null;
  return path.join(stateBase(root), 'scratch', dir, LEDGER_NAME);
}

/** Record that the session has seen `file`. Never throws: telemetry must not break a session. */
export function markKnown(root, sessionId, file) {
  const ledger = ledgerFile(root, sessionId);
  if (!ledger || !file) return false;
  try {
    fs.mkdirSync(path.dirname(ledger), { recursive: true });
    fs.appendFileSync(ledger, `${ledgerKey(file, root)}\n`);
    return true;
  } catch {
    return false;
  }
}

/**
 * True when the session has read or written `file`. A ledger that is absent or unreadable
 * means "not known": the gate then asks, which is the safe direction for a gate that only asks.
 */
export function isKnown(root, sessionId, file) {
  const ledger = ledgerFile(root, sessionId);
  if (!ledger) return false;
  let text;
  try {
    text = fs.readFileSync(ledger, 'utf8');
  } catch {
    return false;
  }
  const key = ledgerKey(file, root);
  return text.split('\n').includes(key);
}

/**
 * The ledger roots a file belongs to: the session's own root, and the root of the project the
 * file lives in when that is a different, initialised one (a sibling worktree, or a path the
 * session reached after changing directory). Never creates a state directory in a root that has none.
 */
export function fileRoots(sessionRoot, absFile) {
  const own = [sessionRoot];
  try {
    const fileRoot = projectRoot(path.dirname(absFile));
    if (fileRoot !== sessionRoot && emberdoorInitialised(fileRoot)) own.push(fileRoot);
  } catch { /* the session root alone */ }
  return own;
}

/** Known in the session's ledger or in the ledger of the file's own project root. */
export function isKnownAnywhere(sessionRoot, sessionId, absFile) {
  return fileRoots(sessionRoot, absFile).some((r) => isKnown(r, sessionId, absFile));
}
