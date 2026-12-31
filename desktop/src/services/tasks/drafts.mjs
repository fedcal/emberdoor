/**
 * Analyses that are being written, in the app's own data and outside the project (REQ-DESK-213): one for each task of each
 * folder. Nobody else sees a draft, and nothing sends it.
 *
 *   read(task)          -> { state: 'found' | 'absent' | 'damaged' | 'newer', draft }
 *   save(task, draft)   -> the time at which it was written, as text. When it fails nothing has changed, and it throws `draft-not-written`
 *   remove(task)        after its text became a version, or when the person throws it away
 *
 *   bring(from, to, ids)   the drafts of a project whose folder was renamed, for former.mjs: one that is in the new folder already stays
 *   drop(from, to, ids)    and then takes away in the old folder those that are the same in the new one
 *
 * A draft is whole on the disk or is the one before it: the store writes beside the file and changes the name in one step. A
 * damaged one is never replaced: the store keeps it beside the new one.
 *
 *   base    the version that was open when the writing began, `{ commit, text }`, or null for a new analysis. With it a version that
 *           arrived meanwhile is told from what the person changed, also when nobody has that commit any more
 *   text    the whole document as it would be saved
 *   typing  what is in an open field and was not kept yet, `{ field, text }`, or null
 *   place   the part where the person was, or null
 *   held    only when there are any: words that the document cannot take as they are, `{ field: text }`, so that they are not lost
 */
import { CommandError } from '../../core/command-error.mjs';
import { LANGUAGES, SECTIONS } from '../../core/tasks/analysis.mjs';
import { LARGEST } from '../../core/tasks/document/read.mjs';
import { isSha } from '../../core/tasks/github-write-paths.mjs';
import { createRecords, NewerFormat } from '../records.mjs';

export const DRAFT_FORMAT = 1;
const COLLECTION = 'analysis-drafts';
const LONGEST_NAME = 200;

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const hasOnly = (value, names) => isObject(value) && Object.keys(value).sort().join() === [...names].sort().join();
/** In bytes, as git keeps them. A longer one could be written and never read again. */
const isText = (value) => typeof value === 'string' && value.length <= LARGEST && value.isWellFormed() && new TextEncoder().encode(value).length <= LARGEST;
const isBase = (value) => value === null || (hasOnly(value, ['commit', 'text']) && isSha(value.commit) && isText(value.text));
const isTyping = (value) => value === null || (hasOnly(value, ['field', 'text']) && typeof value.field === 'string' && value.field.length <= LONGEST_NAME && isText(value.text));
const isPlace = (value) => value === null || SECTIONS.some(({ id }) => id === value);

const isHeld = (value) => isObject(value) && Object.entries(value).every(([field, text]) => field.length <= LONGEST_NAME && isText(text));

/** Whether the window, or the disk, gave a whole draft. */
export const isDraft = (draft) => hasOnly(draft, ['language', 'base', 'text', 'typing', 'place', ...(isObject(draft) && 'held' in draft ? ['held'] : [])]) && (!('held' in draft) || isHeld(draft.held)) && LANGUAGES.includes(draft.language) && isBase(draft.base) && isText(draft.text) && isTyping(draft.typing) && isPlace(draft.place);
const isKept = (value) => isObject(value) && isDraft(value.draft) && typeof value.at === 'string';

export function createDrafts({ dataStore, project, now = () => new Date() }) {
  const records = createRecords(dataStore, { collection: COLLECTION, format: DRAFT_FORMAT });
  const idOf = (folder, task) => JSON.stringify([folder, task]);
  let last = Promise.resolve();
  /** One after the other: of two texts the one that was given later stays. */
  const inTurn = (act) => { const done = last.then(act); last = done.catch(() => {}); return done; };

  const isWhole = ({ state, value, aside }) => state === 'found' && !aside && isKept(value);
  /** Those of the old folder that can be read, with what the new one has. */
  const eachIn = (from, to, ids, act) => inTurn(async () => {
    for (const task of ids) {
      const [before, here] = [await records.load(idOf(from, task)), await records.load(idOf(to, task))];
      if (isWhole(before)) await act(task, before.value, here);
    }
  });

  return Object.freeze({
    bring: (from, to, ids) => eachIn(from, to, ids, async (task, value, here) => { if (here.state === 'absent') await records.save(idOf(to, task), value); }),
    drop: (from, to, ids) => eachIn(from, to, ids, async (task, value, here) => { if (isWhole(here) && JSON.stringify(here.value) === JSON.stringify(value)) await dataStore.remove(COLLECTION, idOf(from, task)); }),
    async read(task) {
      const { state, value, aside } = await records.load(idOf(project.need(), task));
      // One that is only beside its place was put aside because it was damaged, or thrown away half way.
      if (state === 'absent' || state === 'newer') return { state, draft: null, at: null };
      return state === 'found' && !aside && isKept(value) ? { state, ...value } : { state: 'damaged', draft: null, at: null };
    },
    save(task, draft) {
      const id = idOf(project.need(), task);
      if (!isDraft(draft)) throw new CommandError('unexpected');
      const value = { draft, at: now().toISOString() };
      return inTurn(async () => {
        try { await records.save(id, value); } catch (error) {
          if (error instanceof NewerFormat) throw error;
          throw new CommandError('draft-not-written', { cause: error });
        }
        return value.at;
      });
    },
    remove(task) {
      const id = idOf(project.need(), task);
      return inTurn(() => dataStore.remove(COLLECTION, id));
    },
  });
}
