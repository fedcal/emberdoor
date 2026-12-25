/**
 * What the app remembers, behind one port. A `DataStore` keeps documents, and knows nothing of what is in
 * them; src/computer/json-store.mjs keeps them in files, test/memory-store.mjs in memory, and both pass
 * the same tests (test/unit/data-store.test.mjs):
 *
 *   read(collection, id?)            -> { state: 'absent' | 'found' | 'damaged', content, aside }. `aside` is true when there is
 *                                    no document, and `content` is the last one that was left beside it
 *   readAll(collection, ids)         -> a Map from each id to what `read` says of it. For as many as can be open at once
 *   write(collection, id, content, { keep })   whole or not at all. What was there stays beside it when it
 *                                    was damaged, or when `keep` asks for it. When it fails nothing has changed
 *   remove(collection, id?)          with everything that was left beside it
 *   list(collection)                 -> the documents that can be read
 *   subscribe(listener)              -> a function that stops it; the listener gets { collection, id }
 *
 * The format is handled here, once for every store. A document is `{ format, id, value }`. An older one is
 * brought forward step by step; one from a newer app is never read, changed or replaced. Whenever the old one
 * could not be read whole, had an older form or something beside its value, or is not the one that this app read or wrote last, saving leaves a copy of it beside the new one.
 */
export class NewerFormat extends Error {}

const isObject = (value) => typeof value === 'object' && value !== null;
/** Whether `stored` has something that `next` has no place for. */
export const losesFrom = (stored, next) => isObject(stored) && Object.entries(stored).some(([key, value]) => !isObject(next) || !Object.hasOwn(next, key) || losesFrom(value, next[key]));

const formatOf = (content) => (Number.isInteger(content?.format) ? content.format : 1);

/** What a stored document is for this app: brought forward to `format`, step by step, or the reason why it cannot be used. */
function readerOf({ format, migrations }) {
  return function read({ state, content }) {
    if (state !== 'found') return { state, value: null, migrated: false };
    const from = formatOf(content);
    if (from > format) return { state: 'newer', value: null, migrated: false };
    try {
      let current = content;
      for (let step = from; step < format; step += 1) current = { ...migrations[step](current), format: step + 1 };
      return { state: 'found', value: current.value, migrated: from < format };
    } catch {
      return { state: 'damaged', value: null, migrated: false };
    }
  };
}

/**
 * `migrations[n]` makes a document of format n + 1 out of one of format n. `isWhole(value)` is false when
 * saving would lose something of the value that is there.
 */
export function createRecords(store, { collection, format, migrations = {}, isWhole = () => true }) {
  const read = readerOf({ format, migrations });
  /** Something beside the value that this app did not put there, and would not write again. */
  const more = ({ content }) => Object.keys(content).some((key) => !['format', 'id', 'value'].includes(key));
  /** Each document as this app read or wrote it last, to notice what another program changed. */
  const seen = new Map();

  /** `{ state: 'absent' | 'found' | 'damaged' | 'newer', value, migrated }`, and `aside` when the document is gone and this is the one left beside it. */
  async function load(id) {
    const stored = await store.read(collection, id);
    seen.set(id, JSON.stringify(stored.content));
    return { ...read(stored), ...(stored.aside ? { aside: true } : {}) };
  }

  async function put(id, value, stored) {
    const old = read(stored);
    const changed = JSON.stringify(stored.content) !== seen.get(id);
    if (old.state === 'newer') throw new NewerFormat(collection);
    const kept = !stored.aside && (old.state === 'damaged' || old.migrated || (old.state === 'found' && (changed || more(stored) || !isWhole(old.value))));
    const next = { format, id: id ?? null, value };
    await store.write(collection, id, next, { keep: kept });
    seen.set(id, JSON.stringify(next));
    return { kept };
  }

  /** `{ kept }`: whether a copy of the old document was left beside the new one. */
  const save = async (id, value) => put(id, value, await store.read(collection, id));

  /**
   * Several side by side: `[{ id, value, replaces }]`, as many as can be open at once. `replaces` says that the value takes the
   * place of whatever is there, so a change of another program is not kept. `{ written, error }`: the ids of those that
   * were written, and the first error, or null.
   */
  async function saveAll(entries) {
    const stored = await store.readAll(collection, entries.map(({ id }) => id));
    const ended = await Promise.allSettled(entries.map(({ id, value, replaces = false }) => {
      if (replaces) seen.set(id, JSON.stringify(stored.get(id).content));
      return put(id, value, stored.get(id));
    }));
    const written = entries.filter((_, i) => ended[i].status === 'fulfilled').map(({ id }) => id);
    return { written, error: ended.find(({ status }) => status === 'rejected')?.reason ?? null };
  }

  return { load, save, saveAll };
}
