/**
 * What the app itself keeps of the answers of this person, outside the project, for each task of each folder:
 *
 *   a withdrawal that is not in the repository yet, `{ text }`: the file as it will be written. As long as it is
 *   here the app starts nothing for the task (interface 1.3)
 *   the last yes, `{ text, words }`, with the title, the text and the conditions that it was about. The repository has only their
 *   digest: with the words the page can say what changed. And without a network it says whose yes it was
 *
 * One that cannot be read throws: a withdrawal may be there.
 *
 * Both are kept by folder, so they follow a project whose folder was renamed (former.mjs): `bring` before its tasks, `drop` after them.
 */
import { CommandError } from '../../core/command-error.mjs';
import { createRecords } from '../records.mjs';

const FORMAT = 1;
const HELD = 'approval-withdrawals';
const GIVEN = 'approvals-given';
/** In the place of a withdrawal that could not be read where it was: `read` throws for it here too. */
const NOT_READ = Object.freeze({ text: null });
const isText = (value) => typeof value === 'string' && value.length > 0;
const isHeld = (value) => isText(value?.text);
const isYes = (value) => isText(value?.text) && typeof value.words === 'object';

export function createWaiting({ dataStore }) {
  const [held, given] = [HELD, GIVEN].map((collection) => createRecords(dataStore, { collection, format: FORMAT }));
  const idOf = (folder, id) => JSON.stringify([folder, id]);

  /** What is here already stays: it holds as well, and it is newer. */
  async function bringOne(from, to, id) {
    const [before, here] = [await held.load(idOf(from, id)), await held.load(idOf(to, id))];
    const isWhole = before.state === 'found' && !before.aside && isHeld(before.value);
    if (before.state !== 'absent' && here.state === 'absent') await held.save(idOf(to, id), isWhole ? { text: before.value.text } : NOT_READ);
    const yes = await given.load(idOf(from, id));
    // Without it the page only says less, so it stops nothing.
    if (yes.state === 'found' && !yes.aside && (await given.load(idOf(to, id))).state === 'absent') await given.save(idOf(to, id), yes.value).catch(() => {});
  }

  return {
    async read(folder, id) {
      const { state, value, aside } = await held.load(idOf(folder, id));
      if (state === 'absent') return null;
      if (state !== 'found' || aside || !isHeld(value)) throw new CommandError('approvals-not-read');
      return value;
    },
    keep: (folder, id, { text }) => held.save(idOf(folder, id), { text }),
    remove: (folder, id) => dataStore.remove(HELD, idOf(folder, id)),
    /** Null also when it cannot be read: it only makes the page say more. */
    async yes(folder, id) {
      const { state, value, aside } = await given.load(idOf(folder, id));
      return state === 'found' && !aside && isYes(value) ? value : null;
    },
    keepYes: (folder, id, yes) => given.save(idOf(folder, id), yes),
    async bring(from, to, ids) { for (const id of ids) await bringOne(from, to, id); },
    async drop(folder, ids) { for (const id of ids) for (const collection of [HELD, GIVEN]) await dataStore.remove(collection, idOf(folder, id)); },
  };
}
