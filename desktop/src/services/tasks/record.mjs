/**
 * The delivery record of the project, read once for everybody: the fact `delivery` of each task comes out of it.
 *
 *   read({ fresh })   what computer/tasks/delivery-record.mjs answers, with `readAt`: `{ state: 'read' | 'not-used' | 'not-read', … }`.
 *                     Who reads another kind of file of that branch takes `others` from here, so there is one fetch for both
 *
 * To draw a page an answer of the last seconds is enough, and GitHub is not asked. With `fresh` both are asked now. When they say
 * different things they are asked once more, because a merge can come between two questions.
 */
import { changeIn, confirm, factOf, isNotRead, judge, NOT_OF_THIS_PROJECT, notRead, placesIn } from '../../core/tasks/delivery-answer.mjs';
import { shared } from './shared.mjs';

/** A number of an issue, which can never be read as an option of the program. */
const ISSUE = /^[1-9]\d{0,8}$/;

export function createRecord({ deliveryRecord, project, now = () => new Date(), tasks: { facts } }) {
  if (!deliveryRecord) return null;
  const readFrom = shared(async (folder) => ({ ...await deliveryRecord.read(folder), readAt: now().toISOString() }), now, ({ state }) => state !== 'not-read');

  /** GitHub's own word on the change, or null. The tasks of another platform have none there that is known to be theirs. */
  async function changeOf(folder, { key, source }, { file }) {
    if (source.provider !== 'github' || !ISSUE.test(key)) return null;
    return changeIn(await deliveryRecord.change(folder, placesIn(file).repository, key), key);
  }

  async function lookAt(folder, task, fresh) {
    const reading = await readFrom(folder, fresh);
    const found = judge(task, reading);
    const answer = fresh && found.answer === 'known' ? confirm(found, await changeOf(folder, task, reading)) : found;
    return { ...answer, readAt: reading.readAt };
  }

  async function answerOf(task, fresh) {
    if (task.source.provider === 'local') return NOT_OF_THIS_PROJECT;
    const folder = project.folder();
    if (!folder) return notRead('no-project');
    const first = await lookAt(folder, task, fresh);
    return first.answer === 'contradictory' ? lookAt(folder, task, fresh) : first;
  }

  facts.give('delivery', async (task, { fresh }) => {
    const answer = await answerOf(task, fresh);
    return { value: factOf(answer), unread: isNotRead(answer), how: answer };
  }, { tells: 'deliveryRead' });

  return Object.freeze({
    read: async ({ fresh = false } = {}) => {
      const folder = project.folder();
      return folder ? readFrom(folder, fresh) : { state: 'not-read', reason: 'no-project' };
    },
  });
}
