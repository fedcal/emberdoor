/**
 * The answers of people to an analysis (`approval.v1`): which of them count, and the only way in the app to give one or to
 * take it back. This service alone is given `approvalFiles.write`, and hands it on to nobody.
 *
 *   of(task)                   every answer of this task as the step takes it (interface 1.3): `{ file, approval, valid }`. It throws when nobody can say
 *   look(task)                 all that the page shows: see approval-look.mjs
 *   approve(task, seen)        a yes to the version that was seen, and to no other
 *   withdraw(task, { reason }) takes one's own yes back. It holds the app at once, also when it cannot be written yet
 *   finish(task)               writes a withdrawal that waits, or looks whether an answer that nobody knows about has arrived
 *   drop(task)                 forgets a withdrawal that was never sent
 *
 * Each of the last four asks the person in a dialog of the system before anything is written, but for a second try of what was
 * agreed to already, and for looking. An answer for the platform goes out through `tasks.writes`, with the dialog of that
 * path as well. When it does not arrive nothing of it is left on the branch.
 */
import { CommandError } from '../../core/command-error.mjs';
import { branchOf, folderOf } from '../../core/tasks/analysis.mjs';
import { isAuthorUnknown, judged } from '../../core/tasks/may-approve.mjs';
import { approvalIn } from '../../core/tasks/rules.mjs';
import { createGiving, refused } from './approval-give.mjs';
import { createLooking, isLocal, isSame } from './approval-look.mjs';
import { createWaiting } from './approval-waiting.mjs';

/** What git said that the page has words for, as `task.write.detail.*`. */
const SAID = Object.freeze(['branch-in-use', 'branch-moved']);

/** One commit, sent when the task is of a platform. When it does not arrive it is taken away here too. */
function createSending({ write, analysisBranch, delivery, tasks, now }) {
  /** When the sending itself broke: a call is on the disk before it leaves, so without one there nothing left. */
  async function sent(id, made) {
    try { return await tasks.writes.send(id); } catch (error) {
      const { state, writes } = await tasks.writes.open();
      if (state !== 'ok' || writes.some(({ calls }) => calls.some(({ after }) => after === made.commit))) return { outcome: 'unknown' };
      throw error;
    }
  }
  async function send(folder, task, { found, made, author }) {
    const { state, repository } = await delivery.read(folder);
    const change = { kind: 'commit', place: repository, target: branchOf(task.key), with: { commit: made.commit, expected: found.there, base: found.there ? null : found.start }, because: '' };
    const prepared = state === 'found' && repository ? await tasks.writes.prepare(change, { task: task.id }) : { state: 'no', reason: 'not-allowed' };
    if (prepared.state !== 'ready') { await made.undo(); return refused(prepared.reason, prepared.detail); }
    const { outcome, calls } = await sent(prepared.preview.id, made);
    // It arrived, whether this clone can note it or not: its commit stays.
    if (outcome === 'done') { await analysisBranch.sent(folder, { key: task.key, commit: made.commit, author }).catch(() => false); return { outcome }; }
    if (outcome === 'unknown' || outcome === 'partly') return { outcome: 'unknown' };
    await made.undo();
    const { reason = 'unexpected-answer', detail } = calls?.at(-1) ?? {};
    return outcome === 'cancelled' ? { outcome } : refused(reason, detail);
  }
  /** `saved` is told the commit before anything leaves this computer. */
  async function put(folder, task, { found, text, message, saved = async () => {} }) {
    const author = await analysisBranch.author(folder).catch(() => undefined);
    if (!author) return refused(author === null ? 'no-author' : 'author-not-read');
    const made = await write(folder, { key: task.key, seen: found.commit, make: () => text, message, author, at: now().toISOString() });
    if (!made.ok) return made.detail === 'apart' ? refused('apart') : refused(made.reason, SAID.find((one) => one === made.detail));
    try {
      await saved(made.commit);
      return isLocal(task) ? { outcome: 'done' } : await send(folder, task, { found, made, author });
    } catch (error) { await made.undo(); throw error; }
  }
  /** An answer that is proven not to have arrived. False for anything that is not one, such as a version of the analysis. */
  return { put, takeAway: (folder, task, commit) => write(folder, { key: task.key, takeAway: commit }) };
}

/** The function that writes stays in this file: the others of this service get `put`, or only the reading. */
export function createApprovals({ approvalFiles, ...ports }) {
  if (!approvalFiles?.write) return null;
  const { read: filesOf, write } = approvalFiles;
  const { project, now = () => new Date() } = ports;
  const waiting = createWaiting(ports);
  const looking = createLooking({ ...ports, filesOf, waiting, now });

  async function of(task) {
    const folder = project.need();
    // First: when this cannot be read, a withdrawal may be there, and no step may go on.
    const held = await waiting.read(folder, task.id);
    const files = await filesOf(folder, task.key);
    const answers = (isLocal(task) ? files.here : files.there) ?? [];
    // Its file is there: the withdrawal arrived, although nobody was told.
    const waits = held && !answers.some(({ text }) => text === held.text) ? [{ approval: approvalIn(held.text, { now: Infinity }).approval, valid: true, written: false }] : [];
    const given = answers.length > 0 ? await looking.judging(folder, task) : null;
    if (files.state !== 'ok' || (given && !given.rules.wasRead)) {
      // Nobody can judge the others, so they are left out. What this person took back counts at once, without a network too.
      if (waits.length > 0) return waits;
      throw new CommandError('approvals-not-read');
    }
    const all = answers.map(({ name, text }) => ({ file: `${folderOf(task.key)}/approvals/${name}`, read: text === null ? { approval: null, problems: [] } : approvalIn(text, { now: now().getTime() }) }));
    // Of an answer of this person nobody can say whether it is to their own work.
    if (given && isAuthorUnknown(given) && all.some(({ read }) => isSame(read.approval?.by, given.me))) {
      if (waits.length > 0) return waits;
      throw new CommandError('approvals-not-read');
    }
    return [...all.map(({ file, read }) => ({ file, approval: read.approval, valid: judged(given, read) })), ...waits];
  }

  return { of, ...looking.shown(of), ...createGiving({ ...ports, filesOf, now, waiting, looking }, createSending({ ...ports, write, now })) };
}
