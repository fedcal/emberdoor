/**
 * What becomes of the document that a run has left in its folder. A complete one is a version, made by the app and never by an
 * agent, with the same rules as one that a person saves. One that is refused is kept as a draft, with the reason, unless the
 * person has a draft: that one is theirs, and the document stays in its folder. What was stopped stays there too, and the next start goes on with it.
 */
import { withNotes } from '../../core/engine/analysis-run.mjs';
import { isCleanFile } from '../../core/tasks/analysis.mjs';
import { judged, messageOf } from '../../core/tasks/analysis-version.mjs';

const MOVED = 'number-moved:';

export function createFinish({ tasks, branch, worktrees, texts, now }) {
  /** Why it cannot be a version, or its number. */
  async function save(project, task, { language, text }) {
    if (!isCleanFile(text)) return { why: 'hidden-signs' };
    const author = await branch.author(project);
    if (!author) return { why: 'no-author' };
    const [{ versions = [] }, { taskNow }] = [await branch.read(project, task.key), await tasks.facts.read(task.id)];
    const said = judged({ language, versions, text });
    if (!said.ok) return { why: 'unreadable' };
    if (said.missing.some((gap) => gap.startsWith(MOVED))) return { why: 'number-moved' };
    const number = versions.length + 1;
    const made = await branch.save(project, { key: task.key, language, text, seen: null, message: messageOf(task, number, taskNow), author, at: now().toISOString() });
    return made.ok ? { number } : { why: 'not-saved' };
  }

  async function keep(task, { language, text }) {
    const { state } = await tasks.drafts.read(task.id);
    if (state !== 'absent') return false;
    return tasks.drafts.save(task.id, { language, base: null, text, typing: null, place: null }).then(() => true, () => false);
  }

  /** `{ state: 'saved' | 'refused', why, number, hasDraft }` */
  return async function finish(project, task, { folder, leftOut }) {
    const refused = (why, hasDraft = false) => ({ state: 'refused', why, number: null, hasDraft });
    const found = await texts.read(folder, task.key);
    if (!found) return refused('no-document');
    const noted = withNotes(found.text, found.language, { leftOut });
    if (noted === null) return refused('unreadable', await keep(task, found));
    const version = { ...found, text: noted };
    const { why = null, number = null } = await save(project, task, version);
    if (why !== null) return refused(why, await keep(task, version));
    // The folder then has the text that was saved, so it can go on from there. When it cannot, the next start says why.
    await texts.put(folder, task.key, version.language, version.text).then(() => worktrees.analysis(project, task.key)).catch(() => null);
    return { state: 'saved', why: null, number, hasDraft: false };
  };
}
