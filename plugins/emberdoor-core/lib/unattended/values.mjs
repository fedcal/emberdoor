/** Two small functions that the files of this folder share. Pure. */
import crypto from 'node:crypto';

export const sha256 = (v) => crypto.createHash('sha256').update(v).digest('hex');
/** One text for one value, whatever the order of its keys. */
export const canonical = (v) => JSON.stringify(v, (_k, x) => (x !== null && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
