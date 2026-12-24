/**
 * What the app remembers, behind one port. A `DataStore` keeps documents, and knows nothing of what is in
 * them; src/computer/json-store.mjs keeps them in files, test/memory-store.mjs in memory, and both pass
 * the same tests (test/unit/data-store.test.mjs):
 *
 *   read(collection, id?)            -> { state: 'absent' | 'found' | 'damaged', content }
 *   write(collection, id, content)   whole or not at all; what was damaged is kept aside
 *   remove(collection, id?)
 *   list(collection)                 -> the documents that can be read
 *   subscribe(listener)              -> a function that stops it; the listener gets { collection, id }
 *
 * The format is handled here, once for every store. A document is `{ format, id, value }`. An older one is
 * brought forward step by step; one from a newer app is never read, changed or replaced.
 */
export class NewerFormat extends Error {}

const formatOf = (content) => (Number.isInteger(content?.format) ? content.format : 1);

/** `migrations[n]` makes a document of format n + 1 out of one of format n. */
export function createRecords(store, { collection, format, migrations = {} }) {
  /** `{ state: 'absent' | 'found' | 'damaged' | 'newer', value, migrated }` */
  async function load(id) {
    const { state, content } = await store.read(collection, id);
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

  async function save(id, value) {
    if ((await load(id)).state === 'newer') throw new NewerFormat(collection);
    await store.write(collection, id, { format, id: id ?? null, value });
  }

  return { load, save };
}
