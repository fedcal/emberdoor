/** The draft of a project, in the data of the app. It is written after the person saw all of it and said yes. */
import { createRecords } from '../../services/records.mjs';
import { CommandError } from '../../core/command-error.mjs';
import { fromStored, namesIn, problemsOf, toStored, typed } from '../../core/project-draft.mjs';

const COLLECTION = 'project-drafts';

export function commands({ project, dataStore, askToConfirm }) {
  const records = createRecords(dataStore, { collection: COLLECTION, format: 1 });
  const read = async (folder) => {
    const { state, value } = await records.load(folder);
    if (state === 'newer' || state === 'damaged') throw new CommandError('not-read');
    return fromStored(value);
  };
  return {
    'projectDraft.open': async (request) => read(project.seen(request)),
    'projectDraft.save': async (request) => {
      const folder = project.seen(request);
      const draft = typed(request);
      if (!draft) throw new CommandError('not-written');
      const problems = problemsOf(draft);
      if (problems.length > 0) return { outcome: 'wrong', problems };
      const before = await read(folder);
      if (before.idea === draft.idea && before.people === draft.people) return { outcome: 'nothing', draft };
      const empty = draft.idea === '' && draft.people === '';
      const yes = await askToConfirm(empty
        ? { title: ['confirm.draft.remove'], button: ['confirm.draft.remove.yes'] }
        : { title: ['confirm.draft'], lines: [['confirm.draft.idea', { idea: draft.idea }], ['confirm.draft.people', { people: namesIn(draft.people).join(', ') }], ['confirm.draft.where']], button: ['confirm.draft.yes'] });
      if (!yes) return { outcome: 'cancelled' };
      // The question may have been there for long.
      project.seen(request);
      // Emptied, nothing of it stays: a document with two empty fields would still hold the path of the folder.
      if (empty) await dataStore.remove(COLLECTION, folder);
      else await records.save(folder, toStored(draft));
      return { outcome: empty ? 'removed' : 'saved', draft };
    },
  };
}
