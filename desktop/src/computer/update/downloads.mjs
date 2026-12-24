/**
 * The downloaded packages. A file has its final name only when its size and SHA-256 are those of the
 * signed manifest; anything else is removed. One version is kept at a time.
 */
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, open, rename, rm, statfs } from 'node:fs/promises';
import path from 'node:path';
import { UpdateProblem } from '../../core/update/problem.mjs';

/** Room to unpack beside the file itself, and some left for the system. */
const SPARE_BYTES = 200 * 1024 ** 2;

const freeBytes = async (directory) => { const { bavail, bsize } = await statfs(directory); return bavail * bsize; };

export async function hashFile(file) {
  const hash = createHash('sha256');
  for await (const piece of createReadStream(file)) hash.update(piece);
  return hash.digest('hex');
}

async function matches(file, expected) {
  try { return (await hashFile(file)) === expected; } catch { return false; }
}

async function store(pieces, partial, { size, sha256 }) {
  const hash = createHash('sha256');
  let written = 0;
  const handle = await open(partial, 'w', 0o600);
  try {
    for await (const piece of pieces) {
      written += piece.length;
      if (written > size) throw new UpdateProblem('damaged', 'longer than announced');
      hash.update(piece);
      await handle.write(piece);
    }
  } finally { await handle.close(); }
  if (written < size) throw new UpdateProblem('interrupted');
  if (hash.digest('hex') !== sha256) throw new UpdateProblem('damaged');
}

/** What the disk itself says, in the words of the updater. */
const WORDS = { ENOSPC: 'no-space', EDQUOT: 'no-space', EROFS: 'read-only', EACCES: 'read-only', EPERM: 'read-only' };

export function createDownloads({ directory, open: openRemote, free = freeBytes }) {
  const clear = () => rm(directory, { recursive: true, force: true });

  async function fetch(version, file) {
    const target = path.join(directory, file.name);
    if (await matches(target, file.sha256)) return target;
    try {
      await clear();
      await mkdir(directory, { recursive: true, mode: 0o700 });
      if ((await free(directory)) < file.size * 2 + SPARE_BYTES) throw new UpdateProblem('no-space');
      await store(openRemote(version, file.name), `${target}.part`, file);
      await rename(`${target}.part`, target);
      return target;
    } catch (error) {
      await rm(`${target}.part`, { force: true }).catch(() => {});
      throw error instanceof UpdateProblem || !WORDS[error.code] ? error : new UpdateProblem(WORDS[error.code]);
    }
  }

  return Object.freeze({ fetch, clear });
}
