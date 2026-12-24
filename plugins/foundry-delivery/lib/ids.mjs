/**
 * Keys that become a path in the record, on any operating system. Node standard library only.
 *
 * The key of an item is the platform's own (ORD-142, 142), so it is hostile text until it passes here.
 * It is never cleaned up and used: a key that does not fit is refused.
 */
const KEY = /^[A-Za-z0-9][A-Za-z0-9._-]{0,62}$/;
// Names Windows keeps for devices, with or without an extension.
const DEVICE = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i;

const safe = (v) => typeof v === 'string' && KEY.test(v) && !DEVICE.test(v) && !v.includes('..') && !v.endsWith('.') && !v.endsWith('.lock');

export const isItemKey = safe;
export const isReleaseId = safe;

/** The key in `known` that differs from `key` only by case: two folders on one system, one on another. */
export const caseTwin = (key, known) => known.find((k) => k !== key && k.toLowerCase() === key.toLowerCase()) ?? null;
