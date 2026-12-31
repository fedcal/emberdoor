/**
 * Which facts `memory_search` ever returned (ROADMAP M102), read from its events in the local log:
 * each one carries the ids it returned. A fact is never proposed for retirement because it was not
 * retrieved (decision D73): the list is for information, and a fact in the index is read without a search.
 *
 * The log is rolled, so "never" means "not since the first search it still holds". An event written
 * before the ids were recorded says nothing about which facts it returned, and is not counted.
 */
import { activeFacts } from './emberdoor.mjs';
import { readGateLog } from './gates-report.mjs';

const ID = /^fact-\d+$/;

/** `{ measured: true, since, searches, never: fact[] }`, or `{ measured: false, reason }`. */
export function neverRetrieved(root) {
  const log = readGateLog(root);
  if (!log.ok) return { measured: false, reason: log.reason === 'no-log' ? 'this project has no metrics log' : 'the metrics log cannot be read whole' };
  const searches = log.lines.flatMap((line) => {
    let e;
    try { e = JSON.parse(line); } catch { return []; }
    return e?.kind === 'memory_search' && Array.isArray(e.facts) ? [e] : [];
  });
  if (!searches.length) return { measured: false, reason: 'no search that recorded its facts is in the metrics log' };
  const returned = new Set(searches.flatMap((e) => e.facts.filter((id) => typeof id === 'string' && ID.test(id))));
  const days = searches.map((e) => String(e.ts ?? '').slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  return { measured: true, since: days[0] ?? 'an unknown day', searches: searches.length, never: activeFacts(root).filter((f) => !returned.has(f.id)) };
}

/** The lines `emberdoor memory prune` prints under its candidates. */
export function neverRetrievedLines(root, shown = 40) {
  const r = neverRetrieved(root);
  if (!r.measured) return [`  never retrieved: could-not-measure, ${r.reason}`];
  const head = `  never retrieved by memory_search since ${r.since} (${r.searches} searches): ${r.never.length}`;
  return [head, ...r.never.slice(0, shown).map((f) => `    ${f.id} · ${f.type} · ${String(f.title).replace(/\s+/g, ' ')}`),
    ...(r.never.length > shown ? [`    ... and ${r.never.length - shown} more`] : []),
    ...(r.never.length ? ['    For information only: a fact is not retired because nobody searched for it.'] : [])];
}
