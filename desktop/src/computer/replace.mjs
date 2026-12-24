/**
 * Puts one file in the place of another. On Windows a program that looks at files, such as an antivirus or a search
 * index, may hold one for a moment, and the system then refuses. So it is tried again for less than two seconds, and
 * after that the person is told that the file is in use. Until it succeeds, both files are as they were.
 */
import { rename as renameFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { CommandError } from '../core/command-error.mjs';

const HELD = ['EPERM', 'EBUSY'];
const PAUSES_MS = [20, 50, 100, 200, 400, 800];

export function createReplace({ rename = renameFile, platform = process.platform, pause = wait } = {}) {
  return async (from, to) => {
    for (let attempt = 0; ; attempt += 1) {
      try { return await rename(from, to); } catch (error) {
        if (platform !== 'win32' || !HELD.includes(error.code)) throw error;
        if (attempt === PAUSES_MS.length) throw new CommandError('in-use');
      }
      await pause(PAUSES_MS[attempt]);
    }
  };
}
