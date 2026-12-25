/**
 * Reading a file whole, or saying why not. Node standard library only.
 *
 *   readBytes(file)     its bytes. Only a regular file: a named pipe would wait for ever.
 *   readText(file)      its text. Bytes that are not UTF-8 are an error and not a replaced letter.
 *   why(error)          the reason in a few words: never the content of the file.
 *   entry(file)         what is at a path, without following a link: null only when nothing is
 *                       there. "May not look" and "a link that leads nowhere" are not "nothing".
 */

import fs from 'node:fs';

const fault = (code) => Object.assign(new Error(code), { code });

export function readBytes(file) {
  // O_NONBLOCK, where it exists, makes opening a pipe return at once.
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NONBLOCK ?? 0));
  try {
    if (!fs.fstatSync(fd).isFile()) throw fault('not a regular file');
    return fs.readFileSync(fd);
  } finally { fs.closeSync(fd); }
}

export function readText(file) {
  const bytes = readBytes(file);
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); } catch { throw fault('not UTF-8'); }
}

export const why = (e) => e.code ?? 'unreadable';

export function entry(file) {
  try { return fs.lstatSync(file); } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
}
