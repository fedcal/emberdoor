/**
 * Whether two relative paths of a plan name the same file. Compared as text, never read from disk:
 * without case, with "\" as "/", in Unicode NFC and with "./" and doubled slashes removed, so that
 * two writers do not collide on a system that treats the spellings as one file.
 */
import path from 'node:path';

const key = (p) => path.posix.normalize(p.replaceAll('\\', '/')).normalize('NFC').toLowerCase();

export const samePath = (a, b) => key(a) === key(b);
