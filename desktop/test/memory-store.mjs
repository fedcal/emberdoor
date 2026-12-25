/** A second `DataStore`, in memory. It keeps text, as a file or a database would, so nothing is shared by accident. */
export function createMemoryStore() {
  const kept = new Map();
  let aside = [];
  const listeners = new Set();
  const tell = (change) => { for (const listener of listeners) listener(change); };
  const keyOf = (collection, id) => JSON.stringify([collection, id ?? null]);
  const parse = (text) => { try { return { state: 'found', content: JSON.parse(text) }; } catch { return { state: 'damaged', content: null }; } };
  const read = (key) => (kept.has(key) ? parse(kept.get(key)) : { state: 'absent', content: null });
  function readStored(collection, id) {
    const key = keyOf(collection, id);
    const last = kept.has(key) ? undefined : aside.findLast((one) => one.key === key);
    if (!last) return read(key);
    const old = parse(last.text);
    return old.state === 'found' ? { ...old, aside: true } : old;
  }
  return {
    store: {
      read: async (collection, id) => readStored(collection, id),
      readAll: async (collection, ids) => new Map(ids.map((id) => [id, readStored(collection, id)])),
      async write(collection, id, content, { keep = false } = {}) {
        const key = keyOf(collection, id);
        if (keep || read(key).state === 'damaged') aside.push({ key, text: kept.get(key) });
        kept.set(key, JSON.stringify(content));
        tell({ collection, id });
      },
      async remove(collection, id) { const key = keyOf(collection, id); kept.delete(key); aside = aside.filter((one) => one.key !== key); tell({ collection, id }); },
      list: async (collection) => [...kept].filter(([key]) => { const [name, id] = JSON.parse(key); return name === collection && id !== null; }).map(([, text]) => parse(text)).filter((r) => r.state === 'found').map((r) => r.content),
      subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    },
    /** What a test needs and the port does not offer: raw text in, raw text out, and what was kept aside. */
    plant: async (collection, id, text) => { kept.set(keyOf(collection, id), text); },
    raw: async (collection, id) => kept.get(keyOf(collection, id)) ?? null,
    aside: async () => aside.map(({ text }) => text),
    /** The document is gone, and what was left beside it stays. */
    lose: async (collection, id) => { kept.delete(keyOf(collection, id)); },
  };
}
