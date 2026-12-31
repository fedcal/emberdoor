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

/** `ps` can be late on a computer that is busy, as it is just after a crash, so one look without an answer is not the last. */
const LOOKS = 3;
/** On Windows nobody can ever look at an environment. Its own number is all there is, or no folder would be free again. */
const NEVER_KNOWN = process.platform === 'win32';

/** Whether something that it had started may still have the order of its run. When nobody can say, it may. */
async function mayHaveLeft(runId, look) {
  if (NEVER_KNOWN) return false;
  for (let i = 0; i < LOOKS; i += 1) {
    const found = await look(runId);
    if (found !== null) return found.length > 0;
  }
  return true;
}

/** Whether the program of a file may still be there. A number that began at another moment is of another program. */
async function mayBeThere({ pid, born, runId }, look) {
  if (!Number.isSafeInteger(pid) || pid <= 1) return true;
  if (!isRunning(pid)) return isGroupThere(pid) || mayHaveLeft(runId, look);
  const now = await bornOf(pid);
  return born === null || now === null || now === born || mayHaveLeft(runId, look);
}

/** `directory`: the folder of the files, or what says it when it is needed. `carrying` replaces what looks for the programs of a run: a test. */
export function createMarks(directory, { carrying: look = carrying } = {}) {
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
      const found = await Promise.all((await all()).map(async (one) => ({ one, isThere: one?.format !== FORMAT || await mayBeThere(one, look) })));
      await Promise.all(found.filter(({ isThere }) => !isThere).map(({ one }) => forget(one.runId)));
      return found.filter(({ isThere }) => isThere).map(({ one }) => {
        const { folder, taskId, phase, runId, since } = one ?? {};
        return Object.freeze({ folder, taskId, phase, runId, since });
      });
    },
    /** Looks again at one. True when it is gone, and then its file is too. */
    async isGone(runId) {
      const one = (await all()).find((other) => other?.runId === runId);
      if (one !== undefined && (one.format !== FORMAT || await mayBeThere(one, look))) return false;
      await forget(runId);
      return true;
    },
  });
}
