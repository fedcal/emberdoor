/**
 * What the app remembers, behind one port. A `DataStore` keeps documents, and knows nothing of what is in
 * them; src/computer/json-store.mjs keeps them in files, test/memory-store.mjs in memory, and both pass
 * the same tests (test/unit/data-store.test.mjs):
 *
 *   read(collection, id?)            -> { state: 'absent' | 'found' | 'damaged', content, aside }. `aside` is true when there is
 *                                    no document, and `content` is the last one that was left beside it
 *   write(collection, id, content, { keep })   whole or not at all. What was there stays beside it when it
 *                                    was damaged, or when `keep` asks for it. When it fails nothing has changed
 *   remove(collection, id?)          with everything that was left beside it
 *   list(collection)                 -> the documents that can be read
 *   subscribe(listener)              -> a function that stops it; the listener gets { collection, id }
 *
 * The format is handled here, once for every store. A document is `{ format, id, value }`. An older one is
 * brought forward step by step; one from a newer app is never read, changed or replaced. Whenever the old one
 * could not be read whole, or had an older form, saving leaves a copy of it beside the new one.
 */
export class NewerFormat extends Error {}

const formatOf = (content) => (Number.isInteger(content?.format) ? content.format : 1);

/**
 * `migrations[n]` makes a document of format n + 1 out of one of format n. `isWhole(value)` is false when
 * saving would lose something of the value that is there.
 */
export function createRecords(store, { collection, format, migrations = {}, isWhole = () => true }) {
  function read({ state, content }) {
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
  }

  /** `{ state: 'absent' | 'found' | 'damaged' | 'newer', value, migrated }`, and `aside` when the document is gone and this is the one left beside it. */
  async function load(id) {
    const document = await store.read(collection, id);
    return { ...read(document), ...(document.aside ? { aside: true } : {}) };
  }

  /** `{ kept }`: whether a copy of the old document was left beside the new one. */
  async function save(id, value) {
    const old = await load(id);
    if (old.state === 'newer') throw new NewerFormat(collection);
    const kept = !old.aside && (old.state === 'damaged' || old.migrated || (old.state === 'found' && !isWhole(old.value)));
    await store.write(collection, id, { format, id: id ?? null, value }, { keep: kept });
    return { kept };
  }

  return { load, save };
}
