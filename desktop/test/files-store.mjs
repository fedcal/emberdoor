/** A `DataStore` in real files, in a folder of its own for each test, with what test/memory-store.mjs offers beside the port. */
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createJsonStore } from '../src/computer/json-store.mjs';

export function createFilesIn(directory) {
  const fileOf = (collection, id) => (id === undefined ? path.join(directory, `${collection}.json`) : path.join(directory, collection, `${createHash('sha256').update(id).digest('hex').slice(0, 32)}.json`));
  return {
    directory, store: { ...createJsonStore(directory) },
    async plant(collection, id, text) { await mkdir(path.dirname(fileOf(collection, id)), { recursive: true }); await writeFile(fileOf(collection, id), text); },
    lose: (collection, id) => unlink(fileOf(collection, id)),
    raw: (collection, id) => readFile(fileOf(collection, id), 'utf8').catch(() => null),
    aside: async () => Promise.all((await readdir(directory, { recursive: true })).filter((name) => name.endsWith('.kept')).map((name) => readFile(path.join(directory, name), 'utf8'))),
  };
}
