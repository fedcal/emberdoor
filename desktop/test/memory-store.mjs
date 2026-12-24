/** A second `DataStore`, in memory. It keeps text, as a file or a database would, so nothing is shared by accident. */
export function createMemoryStore() {
  const kept = new Map();
  const aside = [];
  const listeners = new Set();
  const tell = (change) => { for (const listener of listeners) listener(change); };
  const keyOf = (collection, id) => JSON.stringify([collection, id ?? null]);
  const parse = (text) => { try { return { state: 'found', content: JSON.parse(text) }; } catch { return { state: 'damaged', content: null }; } };
  const read = (key) => (kept.has(key) ? parse(kept.get(key)) : { state: 'absent', content: null });
  return {
    store: {
      read: async (collection, id) => read(keyOf(collection, id)),
      async write(collection, id, content, { keep = false } = {}) {
        const key = keyOf(collection, id);
        if (keep || read(key).state === 'damaged') aside.push(kept.get(key));
        kept.set(key, JSON.stringify(content));
        tell({ collection, id });
      },
      async remove(collection, id) { kept.delete(keyOf(collection, id)); tell({ collection, id }); },
      list: async (collection) => [...kept].filter(([key]) => { const [name, id] = JSON.parse(key); return name === collection && id !== null; }).map(([, text]) => parse(text)).filter((r) => r.state === 'found').map((r) => r.content),
      subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    },
    /** What a test needs and the port does not offer: raw text in, raw text out, and what was kept aside. */
    plant: async (collection, id, text) => { kept.set(keyOf(collection, id), text); },
    raw: async (collection, id) => kept.get(keyOf(collection, id)) ?? null,
    aside: async () => aside,
  };
}
