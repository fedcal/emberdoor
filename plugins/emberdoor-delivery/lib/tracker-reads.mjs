/**
 * Whether the tracker answered, as the record says it (REQ-DELIV-023). Pure. Node standard library only.
 *
 *   readNote(tenant, reads, said, now) -> entry | null     what this run adds: a change, or a good read when the last is half a day old
 *   summaryOf(reads, now)              -> { status, since, lastGood, stale } | null when nobody ever asked the tracker
 *   fileOfRead(entry), isReadFile(path), problemInRead(entry, path, bytes, about)
 *
 *   entry = { format: 1, tenant, part: 'tracker', status: 'ok' | 'could-not-measure', at }      reads/tracker/<hash>.json
 *
 * A tracker that does not answer moves no task and holds up no release: no condition of a promotion is in it. So without this the record
 * would not say that something is missing. The note opens nothing and closes nothing: whoever may write to the branch can add one.
 * It holds no reason: that one can carry the words of a platform, and `reconcile` prints it.
 */
import { bytesOf, hashOf } from './advance.mjs';

const HOUR = 3_600_000;
const REFRESH = 12 * HOUR;
/** The requirement's own figure: a good read older than this is said, and `status` ends with 2. */
const STALE = 24 * HOUR;
const STATUSES = ['ok', 'could-not-measure'];
const TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const PLACE = /^reads\/tracker\/[a-f0-9]{64}\.json$/;

/** The oldest first. In the same second the one that did not answer counts as the later one. */
const inOrder = (reads) => [...reads].sort((a, b) => (a.at !== b.at ? (a.at < b.at ? -1 : 1) : STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status)));

export function readNote(tenant, reads, said, now) {
  if (!STATUSES.includes(said)) return null;
  const last = inOrder(reads).at(-1);
  const isOld = said === 'ok' && last && Date.parse(now) - Date.parse(last.at) >= REFRESH;
  return !last || last.status !== said || isOld ? { format: 1, tenant: tenant.tenant, part: 'tracker', status: said, at: now } : null;
}

/** `now` in milliseconds. A note from after this moment is left out: a clock was wrong, or a hand wrote it. */
export function summaryOf(reads, now) {
  const past = inOrder(reads.filter((r) => Date.parse(r.at) <= now));
  if (!past.length) return null;
  const { status } = past.at(-1);
  const since = past[past.findLastIndex((r) => r.status !== status) + 1].at;
  const lastGood = past.findLast((r) => r.status === 'ok')?.at ?? null;
  return { status, since, lastGood, stale: lastGood === null || now - Date.parse(lastGood) > STALE };
}

const pathOf = (entry) => `reads/tracker/${hashOf(bytesOf(entry)).slice('sha256:'.length)}.json`;
export const fileOfRead = (entry) => ({ path: pathOf(entry), bytes: Buffer.from(bytesOf(entry), 'utf8') });
export const isReadFile = (path) => PLACE.test(path);

export function problemInRead(entry, path, bytes, { tenant }) {
  if (!entry || typeof entry !== 'object' || Object.keys(entry).join() !== 'format,tenant,part,status,at' || entry.format !== 1 || entry.part !== 'tracker') return 'not the agreed form';
  if (entry.tenant !== tenant) return 'it belongs to another tenant';
  if (!STATUSES.includes(entry.status) || !TIME.test(entry.at) || Number.isNaN(Date.parse(entry.at))) return 'not the agreed form';
  return pathOf(entry) === path && bytes.equals(Buffer.from(bytesOf(entry), 'utf8')) ? null : 'its name is not the hash of what it says';
}
