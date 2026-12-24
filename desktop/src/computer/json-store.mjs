/**
 * The `DataStore` of src/services/records.mjs in files: one JSON document each, in the app's own data
 * directory, readable by this person only. A collection of one document is `<collection>.json`; the others
 * have a folder, where the name of a file says nothing about the project it is for.
 */
import { createHash, randomUUID } from 'node:crypto';
import { copyFile, readdir, readFile, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { writeJson } from './files.mjs';

const missing = (error) => error.code === 'ENOENT';

/** A copy, so that there is a document at every moment. One that may not be read can still be moved. */
const leaveBeside = (file, kept) => copyFile(file, kept).catch(() => rename(file, kept));

export function createJsonStore(directory) {
  const listeners = new Set();
  const tell = (change) => { for (const listener of listeners) listener(change); };
  const fileOf = (collection, id) => (id === undefined ? path.join(directory, `${collection}.json`) : path.join(directory, collection, `${createHash('sha256').update(id).digest('hex').slice(0, 32)}.json`));

  async function readDocument(file) {
    let text;
    try { text = await readFile(file, 'utf8'); } catch (error) {
      return { state: missing(error) ? 'absent' : 'damaged', content: null };
    }
    try {
      const content = JSON.parse(text);
      if (typeof content === 'object' && content !== null) return { state: 'found', content };
    } catch { /* reported below */ }
    return { state: 'damaged', content: null };
  }

  return {
    read: (collection, id) => readDocument(fileOf(collection, id)),
    async write(collection, id, content, { keep = false } = {}) {
      const file = fileOf(collection, id);
      if (keep || (await readDocument(file)).state === 'damaged') await leaveBeside(file, `${file}.${randomUUID()}.kept`);
      await writeJson(file, content);
      tell({ collection, id });
    },
    async remove(collection, id) {
      await unlink(fileOf(collection, id)).catch((error) => { if (!missing(error)) throw error; });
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
