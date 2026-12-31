/**
 * The delivery record of the project, read once for everybody: the fact `delivery` of each task comes out of it.
 *
 *   read({ fresh, waits })   what computer/tasks/delivery-record.mjs answers, with `readAt`: `{ state: 'read' | 'not-used' | 'not-read', … }`.
 *                            Who reads another kind of file of that branch takes `others` from here, so there is one fetch for both
 *
 *   watch(listener)          is called when the record of the open project says something else than before
 *
 * A page never waits for it: it gets the last answer, or "not read" with the reason `reading`, and is told when there is another
 * (ahead.mjs). GitHub is not asked. With `fresh` both are asked now, and waited for. When they say different things they are asked
 * once more, because a merge can come between two questions. `waits` is for work in the background: the shared answer, waited for.
 */
import { changeIn, confirm, factOf, isNotRead, judge, NOT_OF_THIS_PROJECT, notRead, placesIn } from '../../core/tasks/delivery-answer.mjs';
import { readAhead } from './ahead.mjs';

/** A number of an issue, which can never be read as an option of the program. */
const ISSUE = /^[1-9]\d{0,8}$/;

export function createRecord({ deliveryRecord, project, now = () => new Date(), tell = () => {}, tasks: { facts } }) {
  if (!deliveryRecord) return null;
  const listeners = new Set();
  const record = readAhead({
    ask: async (folder) => ({ ...await deliveryRecord.read(folder), readAt: now().toISOString() }), now,
    wordsOf: ({ readAt, ...said }) => JSON.stringify(said),
    onNews: (folder) => { if (folder === project.folder()) tell('task'); },
    onAnswer: (folder) => { if (folder === project.folder()) for (const listener of [...listeners]) listener(); },
  });
  const readFrom = async (folder, { fresh, waits }) => (fresh ? record.fresh(folder) : waits ? record.whole(folder) : record.page(folder));

  /** GitHub's own word on the change, or null. The tasks of another platform have none there that is known to be theirs. */
  async function changeOf(folder, { key, source }, { file }) {
    if (source.provider !== 'github' || !ISSUE.test(key)) return null;
    return changeIn(await deliveryRecord.change(folder, placesIn(file).repository, key), key);
  }

  async function lookAt(folder, task, how) {
    const reading = await readFrom(folder, how);
    const found = judge(task, reading);
    const answer = how.fresh && found.answer === 'known' ? confirm(found, await changeOf(folder, task, reading)) : found;
    return { ...answer, readAt: reading.readAt ?? null };
  }

  async function answerOf(task, how) {
    if (task.source.provider === 'local') return NOT_OF_THIS_PROJECT;
    const folder = project.folder();
    if (!folder) return notRead('no-project');
    const first = await lookAt(folder, task, how);
    return first.answer === 'contradictory' ? lookAt(folder, task, how) : first;
  }

  facts.give('delivery', async (task, how) => {
    const answer = await answerOf(task, how);
    return { value: factOf(answer), unread: isNotRead(answer), how: answer };
  }, { tells: 'deliveryRead' });

  return Object.freeze({
    watch(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    read: async ({ fresh = false, waits = false } = {}) => {
      const folder = project.folder();
      return folder ? readFrom(folder, { fresh, waits }) : { state: 'not-read', reason: 'no-project' };
    },
  });
}
