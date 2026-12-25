/**
 * Whether a file on disk is the one git holds (ROADMAP M137). The inventory makes no hash of its own.
 * The id git gives is a hash of the contents too: build.mjs keeps it only for a committed file that can
 * be on the reading list.
 *
 * git is not asked to compare, because that would start the filters a project can name in its own
 * settings. The record git keeps of each file (its times, its size, its number) is read instead, and
 * where it differs the bytes are laid beside the blob. A file whose text a filter or a line-end rule
 * converts is therefore called changed once its record differs, even when git would not.
 */
import fs from 'node:fs';
import path from 'node:path';
import { runGitWhole } from '../safe-git.mjs';

const OPTIONS = { timeoutMs: 60_000, maxBuffer: 256 * 1024 * 1024 };
const LINK = '120000';
const LOW_32 = 0xffffffffn;

/** When git last wrote its record of the repository at `top`, in nanoseconds; null when that cannot be told. */
export function recordTime(top) {
  try {
    const { output } = runGitWhole(top, ['rev-parse', '--git-path', 'index'], OPTIONS);
    return fs.lstatSync(path.resolve(top, output.toString('utf8').replace(/\r?\n$/, '')), { bigint: true }).mtimeNs;
  } catch {
    return null;
  }
}

/** Whether the record of git describes the file as it is. A file as young as the record is not trusted to it. */
export function isAsRecorded(file, record, writtenAt) {
  if (!record || writtenAt === null) return false;
  let st;
  try { st = fs.lstatSync(file, { bigint: true }); } catch { return false; }
  const at = ([seconds, nano]) => BigInt(seconds) * 1_000_000_000n + BigInt(nano);
  return st.mtimeNs < writtenAt && at(record.ctime) === st.ctimeNs && at(record.mtime) === st.mtimeNs
    && BigInt(record.ino) === (st.ino & LOW_32) && BigInt(record.size) === (st.size & LOW_32);
}

/** Whether the file has another size than git recorded. It needs no time stamp and no file number. */
export function isResized(file, record) {
  if (!record) return false;
  try { return BigInt(record.size) !== (fs.lstatSync(file, { bigint: true }).size & LOW_32); } catch { return false; }
}

/** The bytes git would hold for a link: where it points. Null when the file is not what git recorded. */
export function linkBytes(file, mode) {
  if (mode !== LINK) return null;
  try { return fs.readlinkSync(file, { encoding: 'buffer' }); } catch { return null; }
}
export const isLinkMode = (mode) => mode === LINK;

/**
 * For each `{ id, bytes }`, whether the blob `id` of git holds exactly these bytes. The lengths are
 * asked first, so that a large blob is not brought in to be compared with a small file.
 */
export function sameAsBlobs(top, files) {
  if (!files.length) return [];
  const ask = (option, ids) => runGitWhole(top, ['--no-replace-objects', 'cat-file', option], { ...OPTIONS, input: ids.map((id) => `${id}\n`).join('') }).output;
  const lengths = ask('--batch-check', files.map((f) => f.id)).toString('latin1').split('\n');
  const near = files.map((f, i) => lengths[i] === `${f.id} blob ${f.bytes.length}`);
  const asked = files.filter((_, i) => near[i]);
  const blobs = asked.length ? ask('--batch', asked.map((f) => f.id)) : null;
  let from = 0;
  return files.map((f, i) => {
    if (!near[i]) return false;
    const start = blobs.indexOf(10, from) + 1;
    from = start + f.bytes.length + 1;
    return blobs.subarray(start, start + f.bytes.length).equals(f.bytes);
  });
}
