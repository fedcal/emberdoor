/** What the disk says of a folder, whatever its name: `diskOf` is the same after it was renamed or moved on the same disk. */
import { stat } from 'node:fs/promises';

/**
 * Its number on the disk, and when it was made: a number is given again once its folder is gone, so alone it says nothing. Null
 * when the disk does not keep one of the two. Node.js then answers zero for the time, or the time of the last change.
 */
export const identityIn = ({ ino, birthtimeNs, ctimeNs }) => (ino > 0n && birthtimeNs > 0n && birthtimeNs !== ctimeNs ? `${ino}-${birthtimeNs}` : null);
export const diskOf = (folder) => stat(folder, { bigint: true }).then(identityIn, () => null);

/** Only when the system says that nothing has that name. A folder that may not be read is there. */
export const isGone = (folder) => stat(folder).then(() => false, ({ code }) => ['ENOENT', 'ENOTDIR'].includes(code));
