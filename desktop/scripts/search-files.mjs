import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

/** What Windows says of a file that a program keeps for itself, as Chromium does with some of its own while it runs. */
const HELD = ['EBUSY', 'EPERM', 'EACCES'];

/**
 * The files below `directory` that hold `text`, as UTF-8 or as the UTF-16 that Chromium also writes. `unread` are those that
 * could not be looked at: nothing is known of them, so whoever asks has to say what that means.
 */
export async function filesHolding(directory, text, { read = readFile } = {}) {
  const shapes = [Buffer.from(text, 'utf8'), Buffer.from(text, 'utf16le')];
  const entries = await readdir(directory, { recursive: true, withFileTypes: true });
  const files = entries.filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name));
  const found = await Promise.all(files.map(async (file) => {
    try { const bytes = await read(file); return shapes.some((s) => bytes.includes(s)) ? 'holding' : 'clean'; } catch (error) { if (HELD.includes(error.code)) return 'unread'; throw error; }
  }));
  const those = (what) => files.filter((_, i) => found[i] === what);
  return { searched: files.length - those('unread').length, holding: those('holding'), unread: those('unread') };
}
