/**
 * The time a scan may take. Cooperative: it is asked between files and statements, so it bounds
 * the work only because every expression run on scanned text is linear (test/scan-ledger).
 */
let total = Infinity;
let file = Infinity;

export class TimeUp extends Error {
  constructor(whole) { super('time limit'); this.whole = whole; }
}

export function startClock(ms) { total = Date.now() + ms; file = Infinity; }
export function startFile(ms) { file = Date.now() + ms; }
export function endFile() { file = Infinity; }

export function tick() {
  const now = Date.now();
  if (now > total) throw new TimeUp(true);
  if (now > file) throw new TimeUp(false);
}
