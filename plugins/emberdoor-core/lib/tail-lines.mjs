/**
 * The lines of a file from its end, read block by block and only as far as they are asked for
 * (ROADMAP M94). Node standard library only.
 */
import fs from 'node:fs';

const FIRST_BLOCK = 64 * 1024;
const NEWLINE = 0x0a;

/**
 * Gives what `text.split('\n')` holds, last line first, and stops after `maxLines` lines or `maxBytes`
 * bytes. A line that begins before that limit is not given. Throws when the file cannot be read.
 */
export function* linesFromEnd(file, { maxLines, maxBytes }) {
  const fd = fs.openSync(file, 'r');
  try {
    const { size } = fs.fstatSync(fd);
    const limit = Math.max(0, size - maxBytes);
    let end = size;
    let later = []; // the pieces of the line that is still without its beginning
    let given = 0;
    for (let block = FIRST_BLOCK; end > limit; block *= 2) {
      const start = Math.max(limit, end - block);
      const buffer = Buffer.alloc(end - start);
      for (let at = 0; at < buffer.length;) {
        const n = fs.readSync(fd, buffer, at, buffer.length - at, start + at);
        if (n === 0) throw new Error('the file became shorter while it was read');
        at += n;
      }
      let stop = buffer.length;
      while (stop > 0) {
        const newline = buffer.lastIndexOf(NEWLINE, stop - 1);
        if (newline < 0) break;
        yield Buffer.concat([buffer.subarray(newline + 1, stop), ...later]).toString('utf8');
        given += 1;
        if (given >= maxLines) return;
        later = [];
        stop = newline;
      }
      later = [buffer.subarray(0, stop), ...later];
      end = start;
    }
    if (end === 0) yield Buffer.concat(later).toString('utf8');
  } finally {
    fs.closeSync(fd);
  }
}
