/**
 * Reads the list of a Jira project page by page (interfaces 2.1 and 2.3). The program gives one page for each run and calls nobody
 * back, so this keeps where each page began, and waits until a page is kept before it asks for the next one.
 *
 * Two lists, one after the other: `choice` has the tasks that were asked for, and `known` those that changed since the last reading,
 * also closed ones. Of these only the tasks that are kept here already are given, as `outside`.
 */
import { RECENT_DAYS } from '../../core/tasks/github-task.mjs';
import { partial, readOk } from '../../core/tasks/platform.mjs';

const DAY_MS = 24 * 60 * 60 * 1000;
/** The program takes no more than this. */
const MOST_DAYS = 3650;
const START = Object.freeze({ list: 'choice', next: null });
const isCursor = (from) => ['choice', 'known'].includes(from?.list) && (from.next === null || typeof from.next === 'string');

/** Whole days back to that time, and one more, because Jira counts in the time zone of the account. */
const daysSince = (since, now) => Math.min(MOST_DAYS, Math.max(1, Math.ceil((now.getTime() - Date.parse(since)) / DAY_MS) + 1));

function filterOf({ list }, { much, since }, now) {
  if (list === 'known') return { open: false, days: daysSince(since, now) };
  return much === 'recent' ? { open: true, days: RECENT_DAYS } : {};
}

/** What each task of a page is. `seen` has those of this reading: one that comes twice says that the list changed. */
function entriesOf(tasks, { list }, { known, seen }) {
  return tasks.flatMap((task) => {
    if (list === 'known') return known.has(task.id) && !seen.has(task.id) ? [{ key: task.key, kind: 'outside', task }] : [];
    return [{ key: task.key, kind: seen.has(task.id) ? 'duplicates' : 'task', task }];
  });
}

/** `read({ filter, next })` answers one page as `readingFrom` does. */
export async function listJira(read, filter, onPage, { now, stop }) {
  const known = new Set(filter.known ?? []);
  const seen = new Set();
  const counts = { received: 0, duplicates: 0, outside: 0 };
  const chosen = [];
  let at = isCursor(filter.from) ? filter.from : START;
  let last = null;
  let moved = false;
  const restOf = (next, more = {}) => ({ ...counts, drafts: 0, leftOut: 0, unseen: 0, next, until: null, ...more });
  const part = (reason, next, { detail, ...more } = {}) => ({ ...partial(chosen, last ?? now().toISOString().replace(/\.\d{3}Z$/, 'Z'), reason), ...(detail ? { detail } : {}), rest: restOf(next, more) });
  const whyOf = ({ retryAfter, detail }) => ({ detail, ...(retryAfter === undefined ? {} : { until: new Date(now().getTime() + retryAfter * 1000).toISOString().replace(/\.\d{3}Z$/, 'Z') }) });

  for (;;) {
    if (stop?.aborted) return part('stopped', at);
    const page = await read({ filter: filterOf(at, filter, now()), next: at.next });
    // Where the list was is not known any more: from its beginning nothing is missing, and what came already is not counted twice.
    if (page.isStale && at.next !== null) return part('unexpected-answer', START, { moved: true });
    if (page.state === 'not-read') return last === null && at.next === null && at.list === 'choice' ? page : part(page.reason, at, whyOf(page));
    const entries = entriesOf(page.value, at, { known, seen });
    for (const { kind, task } of entries) {
      counts.received += 1;
      if (kind !== 'task') counts[kind] += 1;
      if (kind === 'duplicates') moved = true;
      if (kind === 'task') chosen.push(task);
      seen.add(task.id);
    }
    last = page.at;
    await onPage({ tasks: entries.filter(({ kind }) => kind === 'task').map(({ task }) => task), read: chosen.length, entries, from: at });
    if (page.state === 'partial') return part(page.reason, page.next === null ? null : { ...at, next: page.next }, whyOf(page));
    if (moved) return part('unexpected-answer', START, { moved: true });
    if (page.next !== null) at = { ...at, next: page.next };
    else if (at.list === 'choice' && filter.much === 'recent' && known.size > 0 && filter.since) at = { list: 'known', next: null };
    else return { ...readOk(chosen, last), rest: restOf(null) };
  }
}
