/**
 * The tasks of a project whose folder was renamed or moved. They are kept by folder, so a new name would hide them.
 *
 *   look(folder)            the folder that is gone and may be this project, or null: { folder, sign, count, local, own, both }.
 *                          `own` is how many tasks are here already, and `both` how many of them are there too
 *   bring(folder, before)   after the yes of a person: `{ count, stays }`, how many came and the keys of those that could not
 *   refuse(folder, before)  a no: it is never asked again of these two
 *
 * Of each folder that was opened the app keeps `{ disk, open, no, ending }`: what the disk says of it, whether the question may
 * still come, the folders that were answered, and the one whose tasks are all here and not yet deleted there. All are copied
 * before anything is deleted, so whoever stops halfway finds each task in one of the two or in both. What a person took back comes
 * before the tasks: a task is never here without the withdrawal that holds it. So do the analyses that were being written (drafts.mjs).
 */
import { signBetween, SIGNS } from '../../core/tasks/former.mjs';
import { createRecords } from '../records.mjs';
import { createWaiting } from './approval-waiting.mjs';

const FOLDERS = 'task-folders';
const isList = (value) => Array.isArray(value) && value.every((one) => typeof one === 'string');
const isKnown = (value) => typeof value?.open === 'boolean' && isList(value.no);
const NEW = Object.freeze({ disk: null, open: true, no: [], ending: null });

/** What is kept of each folder, and which others may be the same project. */
function createLook({ dataStore, store, diskOf, isGone, repositoryOf }) {
  const records = createRecords(dataStore, { collection: FOLDERS, format: 1, isWhole: isKnown });
  const load = async (folder) => { const { state, value } = await records.load(folder); return state === 'found' && isKnown(value) ? value : null; };

  /** Another folder in the place of one that was known is opened for the first time too. */
  async function knownOf(folder) {
    const [kept, disk] = await Promise.all([load(folder), diskOf(folder)]);
    const isFirst = !kept || (kept.disk !== null && disk !== null && kept.disk !== disk);
    return { kept, now: { ...NEW, ...kept, disk, open: isFirst || kept.open } };
  }

  async function candidates(folder, { disk, no }) {
    const all = await store.folders();
    const here = new Set(all.find((one) => one.folder === folder)?.tasks.map(({ id }) => id));
    const repository = await repositoryOf(folder);
    const found = [];
    for (const { folder: before, tasks } of all) {
      if (before === folder || no.includes(before) || tasks.length === 0) continue;
      const ids = tasks.map(({ id }) => id);
      const sign = signBetween({ folder, disk, repository }, { folder: before, disk: (await load(before))?.disk ?? null, ids });
      if (sign && await isGone(before)) found.push({ folder: before, sign, count: ids.length, local: ids.filter((id) => id.startsWith('local:')).length, own: here.size, both: ids.filter((id) => here.has(id)).length });
    }
    return found.sort((one, other) => SIGNS.indexOf(one.sign) - SIGNS.indexOf(other.sign) || other.count - one.count);
  }

  return { records, knownOf, candidates };
}

export function createFormer({ dataStore, store, drafts, diskOf, isGone, repositoryOf }) {
  const { records, knownOf, candidates } = createLook({ dataStore, store, diskOf, isGone, repositoryOf });
  const answers = createWaiting({ dataStore });
  const idsIn = async (folder) => (await store.folders()).find((one) => one.folder === folder)?.tasks.map(({ id }) => id) ?? [];
  let last = Promise.resolve();
  const inTurn = (work) => { const turn = last.then(work); last = turn.catch(() => {}); return turn; };

  /** Deletes there what is here. When the folder is back its copy stays: it is a project again. */
  async function end(folder, known) {
    if (await isGone(known.ending)) {
      const before = await idsIn(known.ending);
      await store.dropCopied(known.ending, folder);
      const stay = new Set(await idsIn(known.ending));
      const gone = before.filter((id) => !stay.has(id));
      await answers.drop(known.ending, gone);
      await drafts.drop(known.ending, folder, gone);
      // If it ever comes back it is opened for the first time again.
      await dataStore.remove(FOLDERS, known.ending);
    }
    return { ...known, ending: null };
  }

  async function look(folder) {
    const { kept, now } = await knownOf(folder);
    const known = now.ending ? await end(folder, now).catch(() => now) : now;
    const [first = null] = known.open ? await candidates(folder, known) : [];
    const next = { ...known, open: first !== null };
    if (JSON.stringify(next) !== JSON.stringify(kept)) await records.save(folder, next);
    return first;
  }

  async function bring(folder, before) {
    const ids = await idsIn(before);
    await answers.bring(before, folder, ids);
    await drafts.bring(before, folder, ids);
    const { brought, stays } = await store.copyFrom(before, folder);
    const { now } = await knownOf(folder);
    const known = { ...now, no: [...now.no, before], ending: before };
    await records.save(folder, known);
    // All of them are here: what is left to delete there is deleted at the next start, if not now.
    await end(folder, known).then((ended) => records.save(folder, ended)).catch(() => {});
    return { count: brought, stays };
  }

  return Object.freeze({
    look: (folder) => inTurn(() => look(folder)),
    bring: (folder, before) => inTurn(() => bring(folder, before)),
    refuse: (folder, before) => inTurn(async () => { const { now } = await knownOf(folder); await records.save(folder, { ...now, no: [...now.no, before] }); }),
  });
}
