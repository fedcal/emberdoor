/**
 * One small file for each program that works, in the app's own data folder: it is what is left when the app itself crashes.
 * It is written whole or not at all, before the program gets its work, and deleted when nothing of the program is left.
 *
 * A program of an earlier start of the app is never ended: its number can be another program's by now. It is only looked at.
 * One that is there, or about which nobody can say, holds its folder; one that is gone is forgotten.
 */
import { createHash } from 'node:crypto';
import { readdir, unlink } from 'node:fs/promises';
import path from 'node:path';
import { isRunning } from '../../tasks/program.mjs';
import { readJson, writeJson } from '../../files.mjs';
import { bornOf, carrying, isGroupThere } from './family.mjs';

const FORMAT = 1;
const missing = (error) => { if (error.code !== 'ENOENT') throw error; };

/** Whether something that it had started still has the order of its run. Where nobody can say, its own number is all there is. */
const hasLeft = async (runId) => ((await carrying(runId)) ?? []).length > 0;

/** Whether the program of a file may still be there. A number that began at another moment is of another program. */
async function mayBeThere({ pid, born, runId }) {
  if (!Number.isSafeInteger(pid) || pid <= 1) return true;
  if (!isRunning(pid)) return isGroupThere(pid) || hasLeft(runId);
  const now = await bornOf(pid);
  return born === null || now === null || now === born || hasLeft(runId);
}

/** `directory`: the folder of the files, or what says it when it is needed. */
export function createMarks(directory) {
  const place = () => (typeof directory === 'function' ? directory() : directory);
  const fileOf = (runId) => path.join(place(), `${createHash('sha256').update(runId).digest('hex').slice(0, 32)}.json`);
  const forget = (runId) => unlink(fileOf(runId)).catch(missing);
  async function all() {
    const at = place();
    const names = await readdir(at).catch((error) => { missing(error); return []; });
    return Promise.all(names.filter((name) => name.endsWith('.json')).map((name) => readJson(path.join(at, name))));
  }
  return Object.freeze({
    keep: ({ runId, order: { taskId, phase, folder }, pid, born, since }) => writeJson(fileOf(runId), { format: FORMAT, runId, taskId, phase, folder, pid, born, since }),
    forget,
    /** Those that may still be there. A file that cannot be read is one of them, with nothing that is known. */
    async left() {
      const found = await Promise.all((await all()).map(async (one) => ({ one, isThere: one?.format !== FORMAT || await mayBeThere(one) })));
      await Promise.all(found.filter(({ isThere }) => !isThere).map(({ one }) => forget(one.runId)));
      return found.filter(({ isThere }) => isThere).map(({ one }) => {
        const { folder, taskId, phase, runId, since } = one ?? {};
        return Object.freeze({ folder, taskId, phase, runId, since });
      });
    },
    /** Looks again at one. True when it is gone, and then its file is too. */
    async isGone(runId) {
      const one = (await all()).find((other) => other?.runId === runId);
      if (one !== undefined && (one.format !== FORMAT || await mayBeThere(one))) return false;
      await forget(runId);
      return true;
    },
  });
}
