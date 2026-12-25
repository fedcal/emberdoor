/**
 * What the app itself keeps of the answers of this person, outside the project, for each task of each folder:
 *
 *   a withdrawal that is not in the repository yet, `{ text, commit }`: the file as it will be written, and the commit once there was
 *   one. As long as it is here the app starts nothing for the task (interface 1.3)
 *   the last yes, `{ text, words }`, with the title, the text and the conditions that it was about. The repository has only their
 *   digest: with the words the page can say what changed. And without a network it says whose yes it was
 *
 * One that cannot be read throws: a withdrawal may be there.
 */
import { CommandError } from '../../core/command-error.mjs';
import { createRecords } from '../records.mjs';

const FORMAT = 1;
const HELD = 'approval-withdrawals';
const isText = (value) => typeof value === 'string' && value.length > 0;
const isHeld = (value) => isText(value?.text) && (value.commit === null || isText(value.commit));
const isYes = (value) => isText(value?.text) && typeof value.words === 'object';

export function createWaiting({ dataStore }) {
  const [held, given] = [HELD, 'approvals-given'].map((collection) => createRecords(dataStore, { collection, format: FORMAT }));
  const idOf = (folder, id) => JSON.stringify([folder, id]);

  return {
    async read(folder, id) {
      const { state, value, aside } = await held.load(idOf(folder, id));
      if (state === 'absent') return null;
      if (state !== 'found' || aside || !isHeld(value)) throw new CommandError('approvals-not-read');
      return value;
    },
    keep: (folder, id, { text, commit = null }) => held.save(idOf(folder, id), { text, commit }),
    remove: (folder, id) => dataStore.remove(HELD, idOf(folder, id)),
    /** Null also when it cannot be read: it only makes the page say more. */
    async yes(folder, id) {
      const { state, value, aside } = await given.load(idOf(folder, id));
      return state === 'found' && !aside && isYes(value) ? value : null;
    },
    keepYes: (folder, id, yes) => given.save(idOf(folder, id), yes),
  };
}
