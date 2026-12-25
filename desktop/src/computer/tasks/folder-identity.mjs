/** What the disk says of a folder, whatever its name: `diskOf` is the same after it was renamed or moved on the same disk. */
import { stat } from 'node:fs/promises';

/** Its number on the disk, and when it was made: a number is given again once its folder is gone. Null when the disk has none. */
export async function diskOf(folder) {
  try {
    const { ino, birthtimeMs } = await stat(folder, { bigint: true });
    return ino > 0n ? `${ino}-${birthtimeMs}` : null;
  } catch { return null; }
}

/** Only when the system says that nothing has that name. A folder that may not be read is there. */
export const isGone = (folder) => stat(folder).then(() => false, ({ code }) => ['ENOENT', 'ENOTDIR'].includes(code));
