/**
 * The analysis of the open task: read from its branch, kept as a draft while it is written, and saved as a version. A save is a
 * commit on this computer. Sending it is another step, with its own preview and its own yes (`tasks.writes`), and a task that is only
 * on this computer never gets there.
 */
import { createAnalysisBranch } from '../../computer/tasks/analysis-branch.mjs';
import { CommandError } from '../../core/command-error.mjs';
import { limited } from '../../core/limit.mjs';
import { branchOf, isClean, movedNumbers, readAnalysis } from '../../core/tasks/analysis.mjs';
import { textToHash } from '../../core/tasks/task.mjs';

/** More than a person saves or sends, and too few for a page that asks without end. */
const SELDOM = { most: 20, within: 60_000 };

/** What a version says and lacks. A number that became another condition is a gap like the others: the proofs would be of something else. */
export function judged({ language, versions, text }) {
  const now = readAnalysis(text, { language });
  if (!now.ok) return now;
  const before = versions.map((one) => (one.text === null ? null : readAnalysis(one.text, { language }))).filter((one) => one?.ok).map(({ conditions }) => conditions);
  return { ...now, missing: [...now.missing, ...movedNumbers(before, now.conditions).map((id) => `number-moved:${id}`)] };
}

/** The fact of the step (interface 1.3), or null when the task has no analysis. It throws when nobody can say. */
export async function factOf(branch, folder, task) {
  const found = await branch.read(folder, task.key);
  if (['absent', 'no-repository'].includes(found.state)) return null;
  if (found.state !== 'found') throw new CommandError(`analysis-${found.state}`);
  const { versions } = found;
  const said = judged({ ...found, versions: versions.slice(0, -1) });
  if (!said.ok) throw new CommandError('analysis-unreadable');
  return { version: versions.length, document: found.document, blocking: said.open.length, missing: said.missing };
}

const messageOf = (task, number, digest) => `Analysis of ${task.key}, version ${number}\n\nTask-Text: ${digest}\n`;

export function commands(given, { branch = createAnalysisBranch(given), now = () => new Date() } = {}) {
  const { project, tasks, delivery, tell } = given;
  tasks.facts.give('analysis', (task) => factOf(branch, project.folder(), task));

  /** The task of the request, in the project that the page shows. */
  async function about(request) {
    const folder = project.seen(request);
    const task = await tasks.store.read(request.id);
    if (!task) throw new CommandError('task-gone');
    project.seen(request);
    return { folder, task };
  }
  const authorOf = async (folder) => { const author = await branch.author(folder); if (!author) throw new CommandError('analysis-no-author'); return author; };

  async function save(request) {
    const { folder, task } = await about(request);
    const { state, draft } = await tasks.drafts.read(task.id);
    if (state !== 'found') throw new CommandError('analysis-no-draft');
    if (draft.typing) throw new CommandError('analysis-still-typing');
    if (!isClean(draft.text)) throw new CommandError('analysis-hidden-signs');
    const [author, before, { taskNow }] = [await authorOf(folder), await branch.read(folder, task.key), await tasks.facts.read(task.id)];
    const versions = before.versions ?? [];
    const said = judged({ language: draft.language, versions, text: draft.text });
    if (!said.ok) return { outcome: 'refused', reason: said.reason, numbers: [] };
    const numbers = said.missing.filter((gap) => gap.startsWith('number-moved:')).map((gap) => gap.slice('number-moved:'.length));
    if (numbers.length > 0) return { outcome: 'refused', reason: 'number-moved', numbers };
    const number = versions.length + 1;
    const made = await branch.save(folder, { key: task.key, language: draft.language, text: draft.text, seen: draft.base?.commit ?? null, message: messageOf(task, number, taskNow), author, at: now().toISOString() });
    if (!made.ok) return { outcome: 'refused', reason: made.detail, numbers: [] };
    await tasks.drafts.remove(task.id);
    tell('task');
    return { outcome: 'saved', number };
  }

  /** The next version that the platform does not have. Several go out one by one: each is seen, and each has its own yes. */
  async function prepare(request) {
    const { folder, task } = await about(request);
    if (task.source.provider === 'local') throw new CommandError('analysis-stays-here');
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
  }

  async function send(request) {
    const { folder, task } = await about(request);
    if (task.source.provider === 'local') throw new CommandError('analysis-stays-here');
    const result = await tasks.writes.send(request.preview);
    const [call] = result.calls;
    // What the platform showed is noted here, so that the next one goes on from it. When that fails the page only looks behind.
    if (result.outcome === 'done') await branch.sent(folder, { key: task.key, commit: call.after, author: await authorOf(folder) });
    tell('task');
    return result;
  }

  return {
    'analysis.save': project.changing(limited(save, SELDOM)),
    'analysis.prepare': prepare,
    'analysis.send': project.changing(limited(send, SELDOM)),
  };
}
