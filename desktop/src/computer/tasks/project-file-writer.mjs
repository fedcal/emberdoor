/**
 * Writes a file of the tasks in the working folder of a project: the two names of core/tasks/rules.mjs, and nothing else.
 * It is what a person reads and sends to the others: for who may approve it counts from the main branch only
 * (main-branch-file.mjs).
 *
 *   read(project, name)                       { text, problem, folder, other }; `text` is null when there is no file, and
 *                                             `problem` is null, 'gone', 'link', 'size', 'text' or 'unreadable'
 *   propose(project, name, { before, next })  { outcome: 'shown', id, folder, other, creates, added, removed, lines } is the
 *                                             difference to show; or 'nothing', 'changed', 'wrong' with its `problems`, or
 *                                             'unreadable' with its `problem`
 *   confirm(project, id, say, isGood)         { outcome, code }: 'written', 'cancelled', 'changed', 'held', 'not-shown',
 *                                             'in-use', 'no-right' or 'failed'; `code` is what the system said
 *
 * There is no way to write a text that was not shown: the new one is kept here, and `confirm` takes only the number of the
 * last difference. `say` puts the facts `{ file, creates, added, removed }` in the words of a part, and the question is asked
 * by the dialog of the system. `isGood` may look once more, after the yes, at something that is not in the folder: with a
 * false nothing is written, and the answer is 'held'.
 *
 * The rest is as in delivery-writer.mjs: the new file takes the place of the old one whole, and just before that the old
 * one is read again. Between the two something else could still write. A link is refused, because behind it may be a file of
 * something else.
 */
import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { access, chmod, lstat, mkdir, open, readFile, rename, rmdir, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { CommandError } from '../../core/command-error.mjs';
import { FORMER, PRODUCT } from '../../core/identity.mjs';
import { changeOf, MAX_BYTES, needName } from '../../core/tasks/rules.mjs';
import { createReplace } from '../replace.mjs';
import { placeOf } from '../state-folder.mjs';

const NOT_READ = (problem) => ({ text: null, problem });
const NO_RIGHT = ['EACCES', 'EPERM', 'EROFS'];
const statOf = async (name) => { try { return await lstat(name); } catch (error) { if (error.code === 'ENOENT') return null; throw error; } };
const ended = (outcome, code = null) => Object.freeze({ outcome, code });

/** Every byte counts: what is not UTF-8 is refused, and a mark at the start is part of the text. */
function decoded(bytes) {
  if (bytes.length > MAX_BYTES) return NOT_READ('size');
  try { return { text: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes), problem: null }; } catch { return NOT_READ('text'); }
}

async function textIn(file) {
  const folder = await statOf(path.dirname(file));
  if (!folder) return NOT_READ(null);
  if (!folder.isDirectory()) return NOT_READ('link');
  const own = await statOf(file);
  if (!own) return NOT_READ(null);
  if (!own.isFile()) return NOT_READ('link');
  return own.size > MAX_BYTES ? NOT_READ('size') : decoded(await readFile(file));
}

/** `other` is the second folder of a project that has two, when this file is in it as well. */
async function placeFor(project, name) {
  const { folder } = await placeOf(project);
  const second = [FORMER.folder, PRODUCT.folder].find((one) => one !== folder);
  const there = await statOf(path.join(project, second, name)).catch(() => null);
  return { folder, other: there ? second : null };
}

async function read(project, name) {
  needName(name);
  const place = await placeFor(project, name);
  try {
    if (!(await stat(project)).isDirectory()) return { ...NOT_READ('gone'), ...place };
    return { ...await textIn(path.join(project, place.folder, name)), ...place };
  } catch (error) { return { ...NOT_READ(error.code === 'ENOENT' ? 'gone' : 'unreadable'), ...place }; }
}

const isStill = async ({ project, name, folder, before }) => { const now = await read(project, name); return now.problem === null && now.folder === folder && now.text === before; };

/** The whole text on the disk under another name, with the modes of the old file, or those of any new one. */
async function besides(partial, text, mode) {
  const handle = await open(partial, 'wx');
  try { await handle.writeFile(text); await handle.sync(); } finally { await handle.close(); }
  if (mode !== null) await chmod(partial, mode & 0o777);
}

/** 'written', or 'changed' when the file is not the one that the difference was made from: then nothing was done. */
async function put(asked, { beforeReplacing, disk: { rename: renameFile = rename, ...system } }) {
  const { file, before, next } = asked;
  if (!await isStill(asked)) return 'changed';
  // A new file can take the place of one that its owner closed to writing, so that is asked first.
  if (before !== null) await access(file, constants.W_OK);
  const folder = path.dirname(file);
  const made = await mkdir(folder).then(() => true, (error) => { if (error.code === 'EEXIST') return false; throw error; });
  const partial = `${file}.${randomUUID()}.part`;
  const replace = createReplace({ ...system, rename: async (from, to) => {
    if (!await isStill(asked)) return 'changed';
    await renameFile(from, to);
    return 'written';
  } });
  let done = false;
  try {
    await besides(partial, next, before === null ? null : (await lstat(file)).mode);
    await beforeReplacing({ file });
    const outcome = await replace(partial, file);
    done = outcome === 'written';
    return outcome;
  } finally {
    if (!done) await unlink(partial).catch(() => {});
    if (!done && made) await rmdir(folder).catch(() => {});
  }
}

/** The same, where what the system refuses is an answer as well. */
async function write(asked, hooks) {
  try { return ended(await put(asked, hooks)); } catch (error) {
    if (error instanceof CommandError) return ended(error.message);
    return ended(NO_RIGHT.includes(error.code) ? 'no-right' : 'failed', error.code ?? error.name);
  }
}

/** For the tests: `beforeReplacing` is the last moment at which something else can change the file, and `disk` stands in for the system. */
export function createProjectFileWriter({ askToConfirm }, { beforeReplacing = () => {}, disk = {} } = {}) {
  /** The last difference that was made, `{ id, project, name, folder, file, before, next, facts }`. */
  let shown = null;
  let count = 0;

  async function propose(project, name, { before, next }) {
    needName(name);
    shown = null;
    const { text, problem, folder, other } = await read(project, name);
    if (problem) return { outcome: 'unreadable', problem };
    if (text !== before) return { outcome: 'changed' };
    if (Buffer.byteLength(next) > MAX_BYTES) return { outcome: 'wrong', problems: [{ at: '#', code: 'size', line: null }] };
    const { problems, difference } = changeOf(name, before, next);
    if (problems.length > 0) return { outcome: 'wrong', problems };
    if (!difference) return { outcome: 'nothing' };
    const { creates, added, removed } = difference;
    const file = path.join(project, folder, name);
    count += 1;
    shown = Object.freeze({ id: count, project, name, folder, file, before, next, facts: Object.freeze({ file, creates, added, removed }) });
    return { outcome: 'shown', id: shown.id, folder, other, ...difference };
  }

  async function confirm(project, id, say, isGood = async () => true) {
    const asked = shown;
    if (!asked || asked.id !== id || asked.project !== project) return ended('not-shown');
    if (!await isStill(asked)) return ended('changed');
    if (await askToConfirm(say(asked.facts)) !== true) return ended('cancelled');
    if (!await isGood()) { if (shown === asked) shown = null; return ended('held'); }
    // The question may have been there for long.
    if (shown !== asked) return ended('not-shown');
    shown = null;
    return write(asked, { beforeReplacing, disk });
  }

  return Object.freeze({ read, propose, confirm });
}
