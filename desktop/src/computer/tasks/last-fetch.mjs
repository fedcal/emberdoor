/**
 * When git fetched last from the platform. git keeps no such date: it writes the branches that it was given in `FETCH_HEAD`, once
 * for each fetch, and the time of that file is the time. It counts only when all the branches of `origin` were asked for: after a
 * fetch of one branch, or from another repository, nobody knows how old the others are, and the answer is null.
 */
import { readFile, stat } from 'node:fs/promises';

/** Those that nobody named in the command are marked so. */
const UNNAMED = /^[0-9a-f]+\tnot-for-merge\tbranch '.*' of (.+)$/;
/** git writes the address without `.git` at the end and without who signs in, also in the short form `git@host:path`. Both sides are made equal. */
const plainAddress = (address) => address.replace(/^([a-z+]+:\/\/)[^/@]*@/i, '$1').replace(/^[^/:@]+@(?=[^/:@]+:)/, '').replace(/\/+$/, '').replace(/\.git$/, '').replace(/\/+$/, '');

async function timeOf(file, address) {
  try {
    const [text, { mtime }] = [await readFile(file, 'utf8'), await stat(file)];
    const isWhole = text.split('\n').some((line) => { const [, from] = UNNAMED.exec(line) ?? []; return from !== undefined && plainAddress(from) === plainAddress(address); });
    return isWhole ? mtime.toISOString().replace(/\.\d+Z$/, 'Z') : null;
  } catch { return null; }
}

/** Each folder of a repository has a file of its own, and they share the branches: the later one of `files` counts. */
export async function lastFetch(files, address) {
  const times = await Promise.all([...new Set(files)].map((file) => timeOf(file, address)));
  return times.filter(Boolean).sort().at(-1) ?? null;
}
