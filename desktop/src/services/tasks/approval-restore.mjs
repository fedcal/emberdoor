/**
 * The way out when the platform lost an answer that this computer knows, because its branch was deleted or made again
 * (`isGone` in approval-look.mjs). The lost answers are written there again, in one commit after what the platform has now, and nothing
 * is decided by it: what was taken back stays taken back, and a new yes is given afterwards as any other.
 *
 * Whoever may write in the repository can do it. The dialog says what goes there, and `tasks.writes` shows the whole of it.
 */
import { branchOf } from '../../core/tasks/analysis.mjs';
import { isLocal } from './approval-look.mjs';

const refused = (reason, detail) => ({ outcome: 'refused', reason, ...(detail ? { detail } : {}) });
const say = (key, values = {}) => [`confirm.analysisApproval.${key}`, values];

/** Of what the computer's side said: the platform has all of them by now, one cannot be read, or nobody could ask. */
const whyNot = ({ reason, detail }) => ({ ok: { outcome: 'done' }, 'not-read': refused('approvals-not-read'), 'not-fetched': refused('no-network') })[detail] ?? refused(reason);

export function createRestore({ analysisBranch, askToConfirm, now, looking }, { makeAgain, putAgain, isOpen }) {
  return async function restore(task) {
    const folder = looking.folder();
    if (isLocal(task)) return { outcome: 'done' };
    if (await isOpen(task)) return refused('look-first');
    const author = await analysisBranch.author(folder).catch(() => undefined);
    if (!author) return refused(author === null ? 'no-author' : 'author-not-read');
    const made = await makeAgain(folder, { key: task.key, message: `Write the answers to the analysis of ${task.key} again\n`, author, at: now().toISOString() });
    if (!made.ok) { await looking.asked(folder, task); return whyNot(made); }
    const branch = branchOf(task.key);
    const lines = made.isWhole ? [say('restore.whole', { branch })] : [say('restore.what', { branch, count: made.count }), ...(made.isOther ? [say('restore.other')] : [])];
    if (!await askToConfirm({ title: say('restore', { key: task.key }), button: say('restore.do'), lines: [...lines, say('restore.next')] })) return { outcome: 'cancelled' };
    const answer = await putAgain(folder, task, { made, author });
    await looking.asked(folder, task);
    return answer;
  };
}
