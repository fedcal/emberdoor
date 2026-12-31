/**
 * The way out when the platform lost something that takes a yes away and that this computer knows, because the branch was deleted or made again
 * (`lost` in approval-look.mjs). The withdrawals and the noes are written there again, in one commit after all that the platform has now. **No
 * yes is ever written again, and no branch is sent back**, so what a person agrees to here can only take a yes away. A new one is given
 * afterwards as any other.
 *
 * Whoever may write in the repository can do it. The dialog says how many they are, and that of `tasks.writes` shows the files.
 */
import { branchOf } from '../../core/tasks/analysis.mjs';
import { isLocal } from './approval-look.mjs';

const refused = (reason, detail) => ({ outcome: 'refused', reason, ...(detail ? { detail } : {}) });
const say = (key, values = {}) => [`confirm.analysisApproval.${key}`, values];

/** Of what the computer's side said: the platform has all of them by now, or no analysis at all, one cannot be read, or nobody could ask. */
const whyNot = ({ reason, detail }) => ({ ok: { outcome: 'done' }, 'analysis-gone': refused('analysis-gone'), 'not-read': refused('approvals-not-read'), 'not-fetched': refused('no-network') })[detail] ?? refused(reason);

export function createRestore({ analysisBranch, askToConfirm, now, looking }, { makeAgain, putAgain, isOpen }) {
  return async function restore(task) {
    const folder = looking.folder();
    if (isLocal(task)) return { outcome: 'done' };
    if (await isOpen(task)) return refused('look-first');
    const author = await analysisBranch.author(folder).catch(() => undefined);
    if (!author) return refused(author === null ? 'no-author' : 'author-not-read');
    const made = await makeAgain(folder, { key: task.key, message: `Write the answers to the analysis of ${task.key} again\n`, author, at: now().toISOString() });
    if (!made.ok) { await looking.lost(folder, task, { fresh: true }); return whyNot(made); }
    const lines = [say('restore.what', { branch: branchOf(task.key), count: made.count }), ...(made.isOther ? [say('restore.other')] : []), say('restore.next')];
    if (!await askToConfirm({ title: say('restore', { key: task.key }), button: say('restore.do'), lines })) return { outcome: 'cancelled' };
    const answer = await putAgain(folder, task, { made, author });
    await looking.lost(folder, task, { fresh: true });
    return answer;
  };
}
