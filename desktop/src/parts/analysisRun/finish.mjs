/**
 * What becomes of the document that a run has left in its folder. A complete one is a version, made by the app and never by an
 * agent, with the same rules as one that a person saves. One that is refused is kept as a draft, with the reason, unless the
 * person has a draft: that one is theirs, and the document stays in its folder. What was stopped stays there too, and the next start goes on with it.
 */
import { withNotes } from '../../core/engine/analysis-run.mjs';
import { isCleanFile } from '../../core/tasks/analysis.mjs';
import { judged, messageOf } from '../../core/tasks/analysis-version.mjs';

const MOVED = 'number-moved:';
const HELD = 'held';

export function createFinish({ tasks, branch, worktrees, texts, now }) {
  /** Why it cannot be a version, or its number. */
  async function save(project, task, { language, text }, digest, { mayWrite, isEndKnown }) {
    if (!isCleanFile(text)) return { why: 'hidden-signs' };
    const { versions = [] } = await branch.read(project, task.key);
    // It was saved before, and only the note of the run could not be written: that is no second version.
    if (versions.at(-1)?.text === text) return { number: versions.length };
    const author = await branch.author(project);
    if (!author) return { why: 'no-author' };
    const said = judged({ language, versions, text });
    if (!said.ok) return { why: 'unreadable' };
    if (said.missing.some((gap) => gap.startsWith(MOVED))) return { why: 'number-moved' };
    const number = versions.length + 1;
    if (!mayWrite()) return { why: HELD };
    const made = await branch.save(project, { key: task.key, language, text, seen: null, message: messageOf(task, number, digest, { isEndKnown }), author, at: now().toISOString() });
    return made.ok ? { number } : { why: 'not-saved' };
  }

  async function keep(task, { language, text }) {
    const { state, draft } = await tasks.drafts.read(task.id);
    // The one that an earlier try has kept is this same text.
    if (state !== 'absent') return draft?.text === text;
    return tasks.drafts.save(task.id, { language, base: null, text, typing: null, place: null }).then(() => true, () => false);
  }

  /**
   * `{ state: 'saved' | 'refused', why, number, hasDraft }`. `digest` is that of the text of the task that the agents were given. It can be asked for again.
   * `mayWrite()` is asked just before anything is written in the project or in the folder: when it says no the answer is null, and nothing has changed.
   */
  return async function finish(project, task, { folder, leftOut, digest }, { mayWrite = () => true, isEndKnown = true } = {}) {
    const refused = (why, hasDraft = false) => ({ state: 'refused', why, number: null, hasDraft });
    const found = await texts.read(folder, task.key);
    if (!found) return refused('no-document');
    const noted = withNotes(found.text, found.language, { leftOut });
    if (noted === null) return refused('unreadable', await keep(task, found));
    const version = { ...found, text: noted };
    const { why = null, number = null } = await save(project, task, version, digest, { mayWrite, isEndKnown });
    if (why === HELD) return null;
    if (why !== null) return refused(why, await keep(task, version));
    // The folder then has the text that was saved, so it can go on from there. When it cannot, the next start says why.
    if (mayWrite()) await texts.put(folder, task.key, version.language, version.text).then(() => worktrees.analysis(project, task.key)).catch(() => null);
    return { state: 'saved', why: null, number, hasDraft: false };
  };
}
