/**
 * The `DataStore` of src/services/records.mjs in files: one JSON document each, in the app's own data
 * directory, readable by this person only. A collection of one document is `<collection>.json`; the others
 * have a folder, where the name of a file says nothing about the project it is for.
 */
import { createHash, randomUUID } from 'node:crypto';
import { readdir, readFile, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { parseJson } from '../core/parse-json.mjs';
import { writeJson } from './files.mjs';

const missing = (error) => error.code === 'ENOENT';

/** The old documents that were left beside `file`, the last one first. */
async function keptOf(file) {
  const [directory, start] = [path.dirname(file), `${path.basename(file)}.`];
  const names = await readdir(directory).catch((error) => { if (missing(error)) return []; throw error; });
  const files = names.filter((name) => name.startsWith(start) && name.endsWith('.kept')).map((name) => path.join(directory, name));
  const dated = await Promise.all(files.map(async (name) => ({ name, at: (await stat(name)).mtimeMs })));
  return dated.toSorted((a, b) => b.at - a.at).map(({ name }) => name);
}

export function createJsonStore(directory, { disk } = {}) {
  const listeners = new Set();
  const tell = (change) => { for (const listener of listeners) listener(change); };
  const fileOf = (collection, id) => (id === undefined ? path.join(directory, `${collection}.json`) : path.join(directory, collection, `${createHash('sha256').update(id).digest('hex').slice(0, 32)}.json`));

  async function readDocument(file) {
    let text;
    try { text = await readFile(file, 'utf8'); } catch (error) {
      return { state: missing(error) ? 'absent' : 'damaged', content: null };
    }
    try {
      const content = parseJson(text);
      if (typeof content === 'object' && content !== null) return { state: 'found', content };
    } catch { /* reported below */ }
    return { state: 'damaged', content: null };
  }

  return {
    async read(collection, id) {
      const file = fileOf(collection, id);
      const here = await readDocument(file);
      const [kept] = here.state === 'absent' ? await keptOf(file) : [];
      if (!kept) return here;
      const old = await readDocument(kept);
      return old.state === 'found' ? { ...old, aside: true } : old;
    },
    async write(collection, id, content, { keep = false } = {}) {
      const file = fileOf(collection, id);
      const beside = keep || (await readDocument(file)).state === 'damaged' ? `${file}.${randomUUID()}.kept` : null;
      await writeJson(file, content, { beside, disk });
      tell({ collection, id });
    },
    async remove(collection, id) {
      const file = fileOf(collection, id);
      for (const one of [...await keptOf(file), file]) await unlink(one).catch((error) => { if (!missing(error)) throw error; });
      tell({ collection, id });
    },
    async list(collection) {
      const names = await readdir(path.join(directory, collection)).catch((error) => { if (missing(error)) return []; throw error; });
      const read = await Promise.all(names.filter((name) => name.endsWith('.json')).map((name) => readDocument(path.join(directory, collection, name))));
      return read.filter(({ state }) => state === 'found').map(({ content }) => content);
    },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  };
}
