/**
 * What the folder of an order has of the analysis and of the answer to it, as it is on the disk: the agents read it there, and
 * a worktree can have another analysis than the one that a person approved. No git is asked, so no filter of the project runs.
 */
import { createHash } from 'node:crypto';
import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileIn, folderOf } from '../../core/tasks/analysis.mjs';

const LARGEST = 2 * 1024 * 1024;
const digestOf = (bytes) => `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
/** Git can keep the lines with one sign and give them to the disk with two. The approval has the digest of what git keeps. */
const asKept = (bytes) => Buffer.from(bytes.toString('latin1').replaceAll('\r\n', '\n'), 'latin1');

/** The bytes of a plain file, or null when there is none, when it is too large, or when a link leads there. */
async function bytesOf(root, name) {
  try {
    const file = path.join(root, name);
    if (await realpath(file) !== file) return null;
    const { size } = await stat(file);
    return size > LARGEST ? null : await readFile(file);
  } catch (error) { if (['ENOENT', 'ENOTDIR', 'EISDIR', 'ELOOP'].includes(error.code)) return null; throw error; }
}

async function namesIn(folder) {
  try { return await readdir(folder); } catch (error) { if (['ENOENT', 'ENOTDIR'].includes(error.code)) return []; throw error; }
}

/** `{ documents, approval }`: the digests that the one analysis of the task can have, none when it is not there, and the text of `file` or null. */
export async function readApproved(folder, key, file) {
  const root = await realpath(folder);
  const { state, path: name } = fileIn(key, await namesIn(path.join(root, folderOf(key))));
  const [bytes, answer] = await Promise.all([state === 'found' ? bytesOf(root, name) : null, bytesOf(root, file)]);
  return { documents: bytes === null ? [] : [...new Set([digestOf(bytes), digestOf(asKept(bytes))])], approval: answer?.toString('utf8') ?? null };
}
