/**
 * What the store (store.mjs) does with other folders than the one that is open. `files` has what is on the disk of a folder,
 * whichever is open; `isKnown(content)` says whether a list is one that this app wrote and understands.
 *
 *   folders()              -> [{ folder, tasks, whole }] of every project that has a list which can be read
 *   copyFrom(from, to)     every task of `from` that `to` does not have, or that has a change there which was not sent:
 *                          { brought, stays }. Nothing is deleted. When it fails, what was written is in the list of `to`
 *   dropCopied(from, to)   deletes in `from` what `to` has as well, and nothing else
 */
import { CommandError } from '../../core/command-error.mjs';
import { each } from '../../core/tasks/each.mjs';
import { fateOf } from '../../core/tasks/former.mjs';
import { NewerFormat } from '../records.mjs';

/** So many whole tasks are in memory at a time. */
const AT_ONCE = 500;

/** What the folders have, and what becomes of each task between two of them. */
function createLook({ dataStore, listed, isKnown, files: { writtenOf, read } }) {
  async function folders() {
    const known = (await dataStore.list(listed)).filter((content) => typeof content.id === 'string' && isKnown(content));
    return Promise.all(known.map(async ({ id: folder }) => { const { tasks, whole } = await writtenOf(folder); return { folder, tasks, whole }; }));
  }

  async function readOr(folder, id) {
    try { return await read(folder, id); } catch (error) {
      if (error instanceof CommandError || error instanceof NewerFormat) return null;
      throw error;
    }
  }

  /** Each task of `from` with its fate, some at a time. */
  async function eachFate(from, to, use) {
    const there = await writtenOf(from);
    const here = new Set((await writtenOf(to)).tasks.map(({ id }) => id));
    for (let at = 0; at < there.tasks.length; at += AT_ONCE) {
      await use(await each(there.tasks.slice(at, at + AT_ONCE), async (entry) => {
        const task = await readOr(from, entry.id);
        return { entry, task, fate: fateOf(task, here.has(entry.id) ? await readOr(to, entry.id) : undefined) };
      }));
    }
    return there;
  }

  return { folders, eachFate };
}

export function createFolders({ write, inTurn, ...given }) {
  const { dataStore, lists, listed, files: { recordsOf, writtenOf } } = given;
  const { folders, eachFate } = createLook(given);

  async function copy(from, to) {
    const before = await writtenOf(to);
    const had = new Set(before.tasks.map(({ id }) => id));
    const [came, stays] = [[], []];
    await eachFate(from, to, async (some) => {
      const comes = some.filter(({ fate }) => fate === 'comes');
      if (comes.length > 0) await write(to, comes.map(({ task }) => task));
      came.push(...comes.map(({ entry }) => entry));
      stays.push(...some.filter(({ fate }) => fate === 'stays').map(({ entry }) => entry.key));
    });
    // Those that were made in the other folder are the older ones. In another order nothing is lost.
    const older = came.filter(({ id }) => !had.has(id));
    if (older.length > 0 && before.tasks.length > 0) await lists.save(to, { tasks: [...older, ...before.tasks], whole: before.whole, writing: [] }).catch(() => {});
    return { brought: came.length, stays };
  }

  async function drop(from, to) {
    const gone = new Set();
    const { tasks, whole } = await eachFate(from, to, async (some) => { for (const { entry, fate } of some) if (fate === 'here') gone.add(entry.id); });
    const rest = tasks.filter(({ id }) => !gone.has(id));
    // Named as never written: if this stops halfway, one without its file is not taken for a damaged one.
    if (gone.size > 0) await lists.save(from, { tasks, whole, writing: [...gone] });
    await each([...gone], (id) => dataStore.remove(recordsOf(from).collection, id));
    // A list that was damaged once stays, because it says that something may be missing.
    if (rest.length > 0 || !whole) await lists.save(from, { tasks: rest, whole, writing: [] });
    else await dataStore.remove(listed, from);
  }

  return { folders, copyFrom: (from, to) => inTurn(() => copy(from, to)), dropCopied: (from, to) => inTurn(() => drop(from, to)) };
}
