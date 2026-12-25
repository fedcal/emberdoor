/**
 * What the agents are given about a task, as files beside its analysis in the folder where they work, and the document that they
 * leave there. The files are never saved in the project: a version of an analysis is only its document.
 *
 *   write(folder, key, { text, note })   the materials of the order (interface 3.2). Files of an earlier start make room
 *   document(folder, key)                `{ language, text }` of the analysis that is on the disk, or null
 *   put(folder, key, language, text)     another text in the place of that document
 *
 * A project can hold a link in place of any folder, so whatever leads out of the folder is refused, and a file is put in its
 * place with a change of name, which replaces a link and does not follow it.
 */
import { randomUUID } from 'node:crypto';
import { lstat, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { CommandError } from '../../core/command-error.mjs';
import { fileIn, folderOf, pathOf } from '../../core/tasks/analysis.mjs';
import { LARGEST } from '../../core/tasks/document/read.mjs';
import { resolveInside } from '../files.mjs';

const TEXT = 'task-text.md';
const NOTE = 'note.md';

export function createTaskText() {
  async function put(folder, name, text) {
    const file = path.join(folder, name);
    if (!await resolveInside(folder, path.dirname(file))) throw new CommandError('analysisRun-link');
    const beside = `${file}.${randomUUID()}`;
    try { await writeFile(beside, text, { flag: 'wx' }); await rename(beside, file); } finally { await rm(beside, { force: true }); }
  }
  /** Each folder on the way is looked at before the next one is made in it. */
  async function open(folder, key) {
    let at = folder;
    for (const name of folderOf(key).split('/')) {
      at = path.join(at, name);
      await mkdir(at).catch((error) => { if (error.code !== 'EEXIST') throw error; });
      if (!await resolveInside(folder, at)) throw new CommandError('analysisRun-link');
    }
    return at;
  }

  return Object.freeze({
    async write(folder, key, { text, note }) {
      const at = await open(folder, key);
      const names = [TEXT, ...(note.trim() === '' ? [] : [NOTE])];
      await rm(path.join(at, NOTE), { force: true });
      await put(folder, `${folderOf(key)}/${TEXT}`, text);
      if (names.includes(NOTE)) await put(folder, `${folderOf(key)}/${NOTE}`, note);
      return names.map((name) => ({ what: `${folderOf(key)}/${name}`, outside: name === TEXT }));
    },
    async document(folder, key) {
      const at = path.join(folder, folderOf(key));
      if (!await resolveInside(folder, at)) return null;
      const { state, path: file, language } = fileIn(key, await readdir(at));
      if (state !== 'found') return null;
      const found = await lstat(path.join(folder, file));
      return found.isFile() && found.size <= LARGEST ? { language, text: await readFile(path.join(folder, file), 'utf8') } : null;
    },
    put: (folder, key, language, text) => put(folder, pathOf(key, language), text),
  });
}
