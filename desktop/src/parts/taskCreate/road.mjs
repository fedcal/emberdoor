/** The way of a new task to a platform: its preview, the task of this computer that it is until it has a number, the sending, and what became of it. */
import { CommandError } from '../../core/command-error.mjs';
import { createChange, numberOf, placedBy, shownKey, sourceAt } from '../../core/tasks/create.mjs';
import { allKept, idOf } from '../../core/tasks/task.mjs';
import { idNow, placeAgain, placeOne } from './place.mjs';

const MOST_PREVIEWS = 50;
const cut = (map, most) => { for (const key of [...map.keys()].slice(0, -most)) map.delete(key); };

/** What the services say in codes stays so; anything else that the disk says is one code. */
async function kept(work) {
  try { return await work(); } catch (error) { if (error instanceof CommandError) throw error; throw new CommandError('task-not-written', { cause: error }); }
}

/** The tasks made for one press, `{ records, of, isSaved, isOut }`. `isOut`: at least one of them may have reached the platform, and then all stay. */
function createKeeping({ store, history }) {
  return {
    async save(group) {
      if (group.isSaved) return;
      if (group.of) for (const { id } of group.records) await history.add(id, { what: 'part-of', id: 'part-of', of: group.of });
      await kept(async () => allKept(await store.save(group.records)));
      group.isSaved = true;
    },
    async drop(group) {
      if (group.isOut || !group.isSaved) return;
      const ids = group.records.map(({ id }) => id);
      await store.save([], { without: ids });
      group.isSaved = false;
      for (const id of ids) await history.forget(id);
    },
  };
}

/**
 * What became of the task after something was heard of its write: `{ id, key }` of the one on the platform, or null while it has no
 * number. When the number is there and a file could not be written, `notKept`: the next `open` does it again, and sends nothing.
 * It never throws: what was sent is told whatever happens to the files here.
 */
export async function after(id, place, result, guarded) {
  const { store, history } = guarded;
  try {
    const told = placedBy((await history.read(id)).entries);
    const made = told ?? (numberOf(result) ? { place, calls: result.calls, at: result.at } : null);
    if (!made) return { placed: null };
    guarded.guard();
    const local = await store.read(id);
    const task = local ? await placeOne(local, made, guarded) : await placeAgain(id, made, guarded);
    return { placed: task && { id: task.id, key: task.key } };
  } catch {
    const key = numberOf(result);
    return { placed: null, ...(key === null ? {} : { notKept: { key } }) };
  }
}

/** Everything that prepares and sends. `sending` has the ids that are on their way now. */
export function createRoad(given, platforms) {
  // Without the services, as in a test of the app without its tasks, the commands are there and none can be used.
  const { project, tasks: { store, history, writes } = {}, tell, issueWords } = given;
  const [previews, sending, keeping] = [new Map(), new Set(), createKeeping({ store, history })];
  const news = () => { tell('tasks'); tell('task'); };
  const withGuard = () => { const left = project.left(); return { store, history, platforms, guard: () => { if (left.aborted) throw new CommandError('other-project'); } }; };

  /** Which task it is a part of, when that one is on the same platform. Anything else says nothing to who reads it there. */
  async function wordsFor(place, of) {
    const whole = of ? await idNow(history, of.id) : '';
    const number = whole.slice(whole.indexOf('#') + 1);
    return issueWords(whole === idOf(sourceAt(place, number)) ? shownKey(number) : null);
  }
  const partOf = async (id) => (await history.read(id)).entries.find(({ what }) => what === 'part-of')?.of ?? null;

  async function prepare(folder, record, group, choice) {
    const { place } = choice;
    const words = await wordsFor(place, group.of ?? await partOf(record.id));
    const answer = await writes.prepare(createChange(record, choice, words), { task: record.id });
    if (answer.state !== 'ready') return answer;
    previews.set(answer.preview.id, { folder, group, id: record.id, place });
    cut(previews, MOST_PREVIEWS);
    return { state: 'ready', id: record.id, key: record.key, provider: sourceAt(place).provider, preview: answer.preview };
  }

  return {
    previews, prepare, sending, withGuard, news, keeping,
    async send(folder, previewId) {
      const one = previews.get(previewId);
      if (!one || one.folder !== folder) throw new CommandError('unexpected');
      const guarded = withGuard();
      const { group } = one;
      const ids = [one.id, ...group.records.map(({ id }) => id)];
      ids.forEach((id) => sending.add(id));
      try {
        await keeping.save(group);
        const result = await writes.send(previewId);
        const isOut = result.calls.some(({ outcome }) => ['done', 'unknown'].includes(outcome));
        if (isOut) group.isOut = true;
        // In another project there is nothing to take away: the task stays in its own, and nothing that was typed is lost.
        else await Promise.resolve().then(() => { guarded.guard(); return keeping.drop(group); }).catch(() => {});
        return { result, ...(await after(one.id, one.place, result, guarded)) };
      } finally { ids.forEach((id) => sending.delete(id)); news(); }
    },
  };
}
