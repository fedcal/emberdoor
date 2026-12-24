/**
 * Read one small text file. Node standard library only.
 *
 *   readSmall(file, maxBytes) -> { text } or { problem: 'missing' | 'too-large' | <error code> }
 */
import fs from 'node:fs';

export function readSmall(file, maxBytes) {
  try {
    if (fs.statSync(file).size > maxBytes) return { problem: 'too-large' };
    return { text: fs.readFileSync(file, 'utf8') };
  } catch (err) {
    return { problem: ['ENOENT', 'ENOTDIR'].includes(err.code) ? 'missing' : err.code ?? 'unknown error' };
  }
}
