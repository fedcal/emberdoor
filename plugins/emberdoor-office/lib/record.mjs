/**
 * The record on the disk: one JSON object a line in `events.jsonl`, and one older file when it is full.
 * It is in the plugin's own data folder, never in a project.
 */
import fs from 'node:fs';
import path from 'node:path';
import { readRecord } from './office-event.mjs';

export const MAX_BYTES = 2_000_000;
const CURRENT = 'events.jsonl';
const OLDER = 'events.1.jsonl';
const LOCK = 'events.lock';
/** A process that died while making room leaves its lock behind; after this long it is ignored. */
const LOCK_MS = 10_000;

const sizeOf = (file) => { try { return fs.lstatSync(file).size; } catch (e) { if (e.code === 'ENOENT') return 0; throw e; } };
const ageOf = (file) => { try { return Date.now() - fs.lstatSync(file).mtimeMs; } catch { return 0; } };

/** Moves a full record aside. One process does it; the others go on writing, to whichever file is there. */
function makeRoom(dir) {
  const current = path.join(dir, CURRENT);
  if (sizeOf(current) < MAX_BYTES) return;
  const lock = path.join(dir, LOCK);
  if (ageOf(lock) > LOCK_MS) fs.rmSync(lock, { force: true });
  try { fs.closeSync(fs.openSync(lock, 'wx', 0o600)); } catch { return; }
  try {
    // Asked again under the lock: another process may have made room in the meantime.
    if (sizeOf(current) >= MAX_BYTES) fs.renameSync(current, path.join(dir, OLDER));
  } finally {
    fs.rmSync(lock, { force: true });
  }
}

/** Adds one event. One write in append mode, so that agents working at once do not mix their lines. */
export function append(dir, event) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  makeRoom(dir);
  const { O_APPEND, O_CREAT, O_WRONLY, O_NOFOLLOW = 0 } = fs.constants;
  const fd = fs.openSync(path.join(dir, CURRENT), O_APPEND | O_CREAT | O_WRONLY | O_NOFOLLOW, 0o600);
  try { fs.writeSync(fd, `${JSON.stringify(event)}\n`); } finally { fs.closeSync(fd); }
}

/** The files of the record, the older first, with their text. Empty when nothing was recorded. */
export function readFiles(dir) {
  return [OLDER, CURRENT].flatMap((name) => {
    try { return [{ name, text: fs.readFileSync(path.join(dir, name), 'utf8') }]; } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  });
}

/**
 * All the events in the order they happened. Hooks run side by side in the background, so the order of the
 * lines is the order in which the processes finished: a call can be written after its own result.
 */
export function readEvents(dir) {
  const files = readFiles(dir);
  const { events, unread } = readRecord(files.map((f) => f.text).join('\n'));
  return { files: files.map((f) => f.name), unread, events: events.toSorted((a, b) => Date.parse(a.ts) - Date.parse(b.ts)) };
}
