/**
 * The numbers of one import, which may take several readings. A page of a reading that goes on may bring again what an
 * earlier one had: it is kept again and not counted again. So everything received once is in one number, and they add
 * up to `received`.
 */
const NAMES = ['new', 'present', 'damaged', 'drafts', 'leftOut', 'outside', 'unseen', 'duplicates', 'received'];

export const emptyTally = () => ({ counts: Object.fromEntries(NAMES.map((name) => [name, 0])), keys: new Set(), damaged: [], noComments: new Set(), open: null });

/** The other numbers of a platform that says nothing of each thing, only the `rest` of interface 2.1. */
export function withRest(tally, rest = {}) {
  const counts = { ...tally.counts };
  for (const name of ['drafts', 'leftOut', 'outside', 'unseen', 'duplicates']) {
    counts[name] += rest[name] ?? 0;
    counts.received += rest[name] ?? 0;
  }
  return { ...tally, counts };
}

/** What one entry counts as. `state` is what was found here for its task: absent for one that was not kept. */
const nameOf = (entry, state) => (state && state !== 'absent' ? state : entry.kind === 'task' ? 'new' : entry.kind);

/**
 * The tally with one more page. `states` is by the id of a task; `earlier` are the keys of the readings before this one,
 * and `now` those of this one, which it fills.
 */
export function tallied(tally, entries, states, { earlier, now }) {
  const next = { counts: { ...tally.counts }, keys: new Set(tally.keys), damaged: [...tally.damaged], noComments: new Set(tally.noComments), open: tally.open };
  for (const entry of entries) {
    const { key, task } = entry;
    if (task && states.has(task.id) && states.get(task.id) !== 'damaged' && states.get(task.id) !== 'absent') {
      if (task.unread.includes('comments')) next.noComments.add(task.id);
      else next.noComments.delete(task.id);
    }
    if (key !== null && earlier.has(key)) continue;
    // A page that was read again gives what was counted already: only a second copy is one more thing received.
    if (key !== null && now.has(key) && entry.kind !== 'duplicates') continue;
    next.counts.received += 1;
    if (entry.kind === 'duplicates') { next.counts.duplicates += 1; continue; }
    if (key !== null) { now.add(key); next.keys.add(key); }
    const name = nameOf(entry, task && states.get(task.id));
    next.counts[name] += 1;
    if (name === 'damaged') next.damaged.push(task.key);
    if (name === 'new') next.open ??= task.id;
  }
  return next;
}
