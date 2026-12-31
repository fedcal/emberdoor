/**
 * A reading pass over the reading list (ROADMAP M137, REQ-ADOPT-005): what was read, what was not,
 * and whether the pass is partial. A file counts as read only while it is the one that was read: its
 * mark in the inventory is kept with it. The program cannot see a model read; `done` is what the
 * reader says. Pure; no I/O.
 */

/** `done` is `{ path: mark }`; `marks` is `{ path: mark }` of the inventory now. */
export function coverage({ entries, reading }, done, marks) {
  const listed = (reading.read ?? []).map((f) => f.path);
  const read = listed.filter((p) => Object.hasOwn(done, p) && done[p] === marks.get(p));
  const scanned = entries.filter((e) => e.state === 'scanned').length;
  const left = listed.filter((p) => !read.includes(p));
  const state = listed.length === 0 ? 'not measured' : left.length === 0 ? 'complete' : read.length === 0 ? 'not started' : 'partial';
  return { state, scanned, skipped: entries.length - scanned, entries: entries.length, listed: listed.length, read: read.length, notRead: scanned - read.length, left, neverListed: scanned - listed.length };
}

export const coverageLines = (c) => [
  `Reading pass: ${c.state}.`,
  `  ${c.scanned} scanned + ${c.skipped} skipped = ${c.entries} entries`,
  `  ${c.read} read + ${c.notRead} not read = ${c.scanned} scanned`,
  `  Of those not read, ${c.left.length} are still on the reading list and ${c.neverListed} were never on it (see: emberdoor inventory show reading).`,
];
