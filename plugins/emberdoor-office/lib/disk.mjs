/** The reader of `readProject` for Node, and the follower of the record. Both only read. */
import fs from 'node:fs';
import path from 'node:path';
import { readRecord } from './office-event.mjs';
import { readEvents } from './record.mjs';

const MOST_BYTES = 8_000_000;
const absent = (e) => e.code === 'ENOENT' || e.code === 'ENOTDIR';

export const diskReader = {
  join: (...parts) => path.join(...parts),
  async text(file) {
    try {
      const { size } = fs.statSync(file);
      if (size > MOST_BYTES) throw new Error('too large to read');
      return fs.readFileSync(file, 'utf8');
    } catch (e) { if (absent(e)) return null; throw e; }
  },
  async list(dir) {
    try {
      return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isFile() || e.isDirectory())
        .map((e) => ({ name: e.name, folder: e.isDirectory(), at: e.isDirectory() ? 0 : fs.statSync(path.join(dir, e.name)).mtimeMs }));
    } catch (e) { if (absent(e)) return null; throw e; }
  },
};

const lookAt = (file) => { try { const { ino, size } = fs.statSync(file); return { ino, size }; } catch { return { ino: null, size: 0 }; } };

function readFrom(file, from, to) {
  const fd = fs.openSync(file, 'r');
  try {
    const part = Buffer.alloc(to - from);
    const got = fs.readSync(fd, part, 0, part.length, from);
    return part.subarray(0, got);
  } finally { fs.closeSync(fd); }
}

/**
 * Follows the record. `next()` gives what was added since the last call: `{ again, events }`. `again` is true
 * when the record was changed for another one, or read for the first time, and the events are all there are.
 */
export function follow(dir) {
  const file = path.join(dir, 'events.jsonl');
  let seen = null;
  let read = 0;
  const whole = () => {
    const now = lookAt(file);
    const { events } = readEvents(dir);
    // Up to the last whole line of what was there; a line still being written is read at the next call.
    const text = now.size > 0 ? readFrom(file, 0, now.size) : Buffer.alloc(0);
    read = text.lastIndexOf(10) + 1;
    seen = now.ino;
    return { again: true, events };
  };
  return {
    next() {
      const now = lookAt(file);
      if (seen === null ? now.ino !== null || read === 0 : now.ino !== seen || now.size < read) return seen === null && now.ino === null ? { again: false, events: [] } : whole();
      if (now.size <= read) return { again: false, events: [] };
      const part = readFrom(file, read, now.size);
      const end = part.lastIndexOf(10) + 1;
      read += end;
      return { again: false, events: end > 0 ? readRecord(part.subarray(0, end).toString('utf8')).events : [] };
    },
  };
}
