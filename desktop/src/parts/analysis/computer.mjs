/**
 * The analysis of the open task: read from its branch, kept as a draft while it is corrected, and saved as a version. A save is a
 * commit on this computer. Sending it is another step, with its own preview and its own yes (the `writes` of the tasks), and a task that is only
 * on this computer never gets there.
 */
import { createAnalysisBranch } from '../../computer/tasks/analysis-branch.mjs';
import { createDigest } from '../../computer/tasks/digest.mjs';
import { CommandError } from '../../core/command-error.mjs';
import { limited } from '../../core/limit.mjs';
import { branchOf, isCleanFile, LANGUAGES, pathOf } from '../../core/tasks/analysis.mjs';
import { messageOf } from '../../core/tasks/analysis-version.mjs';
import { createDrafting } from './drafting.mjs';
import { judged, shownOf } from './page.mjs';
import { createWriting, progressOf } from './writing.mjs';

/** More than a person saves or sends, and too few for a page that asks without end. */
const SELDOM = { most: 20, within: 60_000 };
const MOVED = 'number-moved:';

/** The fact of the step (interface 1.3), or null when the task has no analysis. It throws when nobody can say. */
export async function factOf(branch, folder, task) {
  const found = await branch.read(folder, task.key);
  if (['absent', 'no-repository'].includes(found.state)) return null;
  if (found.state !== 'found') throw new CommandError(`analysis-${found.state}`);
  const { versions } = found;
  const said = judged({ ...found, versions: versions.slice(0, -1) });
  if (!said.ok) throw new CommandError('analysis-unreadable');
  return { version: versions.length, document: found.document, blocking: said.open.length, missing: said.missing, approvable: said.approvable === true };
}

const isLocal = ({ source }) => source.provider === 'local';

/** One more version, out of the draft, which is gone afterwards. When it is refused the draft stays. */
function createSave({ tasks, branch, authorOf, now, tell }) {
  return async function save({ folder, task }) {
    const { state, draft } = await tasks.drafts.read(task.id);
    if (state !== 'found') throw new CommandError('analysis-no-draft');
    if (draft.typing) throw new CommandError('analysis-still-typing');
    if (draft.held) throw new CommandError('analysis-held');
    if (!isCleanFile(draft.text)) throw new CommandError('analysis-hidden-signs');
    const [author, before, { taskNow }] = [await authorOf(folder), await branch.read(folder, task.key), await tasks.facts.read(task.id)];
    const versions = before.versions ?? [];
    const said = judged({ language: draft.language, versions, text: draft.text });
    if (!said.ok) return { outcome: 'refused', reason: said.reason, numbers: [] };
    const numbers = said.missing.filter((gap) => gap.startsWith(MOVED)).map((gap) => gap.slice(MOVED.length));
    if (numbers.length > 0) return { outcome: 'refused', reason: 'number-moved', numbers };
    const number = versions.length + 1;
    const made = await branch.save(folder, { key: task.key, language: draft.language, text: draft.text, seen: draft.base?.commit ?? null, message: messageOf(task, number, taskNow), author, at: now().toISOString() });
    if (!made.ok) return { outcome: 'refused', reason: made.detail, numbers: [], folder: made.folder ?? null };
    await tasks.drafts.remove(task.id);
    tell('task');
    return { outcome: 'saved', number };
  };
}

/** The versions that the platform does not have go out one by one: each is seen, and each has its own yes. */
function createSending({ tasks, delivery, branch, authorOf, tell }) {
  const needsPlatform = (task) => { if (isLocal(task)) throw new CommandError('analysis-stays-here'); };
  return {
    async prepare({ folder, task }) {
      needsPlatform(task);
      const [found, { state, repository }] = [await branch.read(folder, task.key), await delivery.read(folder)];
      if (found.state !== 'found') throw new CommandError('analysis-not-there');
      if (state !== 'found' || !repository) throw new CommandError('analysis-no-platform');
      if (found.unsent === null) throw new CommandError('analysis-apart');
      const [commit] = found.unsent;
      if (!commit) throw new CommandError('analysis-all-sent');
      const { there, start } = found;
      const change = { kind: 'commit', place: repository, target: branchOf(task.key), with: { commit, expected: there, base: there ? null : start }, because: '' };
      const answer = await tasks.writes.prepare(change, { task: task.id });
      return { ...answer, left: found.unsent.length };
    },
    async send({ folder, task }, { preview }) {
      needsPlatform(task);
      const result = await tasks.writes.send(preview);
      // What the platform showed is noted here, so that the next one goes on from it. When that fails the page only looks behind.
      if (result.outcome === 'done') {
        await branch.sent(folder, { key: task.key, commit: result.calls[0].after, author: await authorOf(folder).catch(() => null) }).catch(() => false);
      }
      tell('task');
      return result;
    },
  };
}

export function commands(given, { branch = createAnalysisBranch(given), now = () => new Date() } = {}) {
  const { project, tasks, delivery, tell, askToConfirm } = given;
  const authorOf = async (folder) => { const author = await branch.author(folder); if (!author) throw new CommandError('analysis-no-author'); return author; };
  const own = { drafts: tasks.drafts, branch, askToConfirm, sha: createDigest().sha256 };
  const drafting = createDrafting(own);
  const writing = createWriting({ ...own, inTurn: drafting.inTurn });
  const save = createSave({ tasks, branch, authorOf, now, tell });
  const sending = createSending({ tasks, delivery, branch, authorOf, tell });
  tasks.facts.give('analysis', (task) => factOf(branch, project.folder(), task));

  /** Runs `act` for the task of the request, in the project that the page shows. */
  const about = (act) => async (request) => {
    const folder = project.seen(request);
    const task = await tasks.store.read(request.id);
    if (!task) throw new CommandError('task-gone');
    project.seen(request);
    return act({ folder, task, stamp: request.stamp }, request);
  };
  async function read({ folder, task }, { version }) {
    const [found, { state, at, draft }] = [await branch.read(folder, task.key), await tasks.drafts.read(task.id)];
    const shown = found.state === 'found' ? shownOf(found, version) : { state: found.state };
    const { hasPlatform = false, fetched = null } = found;
    return { ...shown, platform: hasPlatform && !isLocal(task) ? { fetched } : null, where: { branch: branchOf(task.key), files: LANGUAGES.map((language) => pathOf(task.key, language)) }, isLocal: isLocal(task), draft: { state, at, ...progressOf(draft) } };
  }

  return {
    'analysis.read': about(read),
    'analysis.edit': about(drafting.open),
    'analysis.form': about((task, { language }) => writing.form(task, { language })),
    'analysis.fill': about((task, { changes, act = null }) => writing.fill(task, { changes, act })),
    'analysis.type': about((task, { field, text }) => drafting.type(task, { field: String(field), text: text === null ? null : String(text) })),
    'analysis.keep': about((task, { field, text }) => drafting.keep(task, { field: String(field), text: String(text) })),
    'analysis.back': about((task, { part }) => drafting.putBack(task, { part: String(part) })),
    'analysis.join': about((task, { choices, seen }) => drafting.join(task, { choices: { ...choices }, seen })),
    'analysis.discard': about(drafting.discard),
    'analysis.save': project.changing(limited(about((task) => drafting.inTurn(() => save(task))), SELDOM)),
    'analysis.prepare': about(sending.prepare),
    'analysis.send': project.changing(limited(about(sending.send), SELDOM)),
  };
}
