/**
 * The answers of people to an analysis (`approval.v1`): which of them count, and the only way in the app to give one or to
 * take it back. This service alone is given `approvalFiles.write`, and hands it on to nobody.
 *
 *   of(task)                   every answer of this task as the step takes it (interface 1.3): `{ file, approval, valid }`. It throws when nobody can say
 *   latest(taskId)             asks the platform for the answers that others gave or took back, before a phase starts: 'ok', or why nobody can say.
 *                              `gone` when the platform lost something that takes a yes away and that is known here: no approval holds until `restore`.
 *                              `analysis-gone` when it has no analysis of the task any more: no approval holds either
 *                              A task that is only here, or that is not here any more, needs no question
 *   look(task)                 all that the page shows, `{ ask }` after the platform was asked: see approval-look.mjs
 *   approve(task, seen)        a yes to the version that was seen, and to no other
 *   withdraw(task, { reason }) takes one's own yes back. It holds the app at once, also when it cannot be written yet
 *   finish(task)               writes a withdrawal that waits, or looks whether an answer that nobody knows about has arrived
 *   drop(task)                 forgets a withdrawal that was never sent
 *   restore(task)              writes there again what takes a yes away, is known here, and that the platform lost: see approval-restore.mjs
 *
 *   answerTrial(task, seen)    a yes or a no to the version on trial, or one's own yes to it taken back: see approval-trial.mjs
 *
 * Each of the last six asks the person in a dialog of the system before anything is written, but for a second try of what was
 * agreed to already, and for looking. An answer for the platform goes out through `tasks.writes`, with the dialog of that
 * path as well. Until it arrives it is on no branch, so nothing of it is left when it does not.
 */
import { CommandError } from '../../core/command-error.mjs';
import { branchOf, folderOf } from '../../core/tasks/analysis.mjs';
import { approvalIn } from '../../core/tasks/rules.mjs';
import { RECORD_BRANCH } from '../../core/tasks/github-write-paths.mjs';
import { createGiving, refused } from './approval-give.mjs';
import { createLooking, isLocal } from './approval-look.mjs';
import { createTrialAnswer } from './approval-trial.mjs';
import { createWaiting } from './approval-waiting.mjs';

/** What git said that the page has words for, as `task.write.detail.*`. */
const SAID = Object.freeze(['branch-moved']);
/** What this service has words for itself. */
const OWN = Object.freeze(['apart', 'not-sent', 'branch-in-use']);
const whyNot = ({ reason, detail, folder }) => (OWN.includes(detail) ? { ...refused(detail), ...(folder ? { folder } : {}) } : refused(reason, SAID.find((one) => one === detail)));

/** One commit, sent when the task is of a platform. */
function createSending({ write, analysisBranch, delivery, tasks, now }) {
  /** When the sending itself broke: a call is on the disk before it leaves, so without one there nothing left. */
  async function sent(id, made) {
    try { return await tasks.writes.send(id); } catch (error) {
      const { state, writes } = await tasks.writes.open();
      if (state !== 'ok' || writes.some(({ calls }) => calls.some(({ after }) => after === made.commit))) return { outcome: 'unknown' };
      throw error;
    }
  }
  async function send(folder, task, { made, target, expected, base = null, noted = async () => {} }) {
    const { state, repository } = await delivery.read(folder);
    const change = { kind: 'commit', place: repository, target, with: { commit: made.commit, expected, base }, because: '' };
    const prepared = state === 'found' && repository ? await tasks.writes.prepare(change, { task: task.id }) : { state: 'no', reason: 'not-allowed' };
    if (prepared.state !== 'ready') return refused(prepared.reason, prepared.detail);
    const { outcome, calls } = await sent(prepared.preview.id, made);
    // It arrived, whether this clone can note it or not.
    if (outcome === 'done') { await noted().catch(() => false); return { outcome }; }
    if (outcome === 'unknown' || outcome === 'partly') return { outcome: 'unknown' };
    const { reason = 'unexpected-answer', detail } = calls?.at(-1) ?? {};
    return outcome === 'cancelled' ? { outcome } : refused(reason, detail);
  }
  /** `keep` is what this app notes for itself. For the platform it comes before anything leaves this computer, and here once the answer is written. */
  async function put(folder, task, { found, text, message, keep = async () => {} }) {
    const author = await analysisBranch.author(folder).catch(() => undefined);
    if (!author) return refused(author === null ? 'no-author' : 'author-not-read');
    const made = await write(folder, { key: task.key, seen: found.commit, make: () => text, message, author, at: now().toISOString(), isLocal: isLocal(task) });
    if (!made.ok) return whyNot(made);
    if (!isLocal(task)) {
      await keep();
      const { there, start } = found;
      return send(folder, task, { made, target: branchOf(task.key), expected: there, base: there ? null : start, noted: () => analysisBranch.sent(folder, { key: task.key, commit: made.commit, author }) });
    }
    // The answer stands without it: the page can then say less of what changed.
    await keep().catch(() => {});
    return { outcome: 'done' };
  }
  /** In the delivery record, after its last commit. */
  async function putInRecord(folder, task, { record, text, message }) {
    const made = await write(folder, { record, text, message, at: now().toISOString() });
    return made.ok ? send(folder, task, { made, target: RECORD_BRANCH, expected: record.tip }) : whyNot(made);
  }
  /** What the platform lost: `made` is made already, and the person has seen what it is. */
  function putAgain(folder, task, { made, author }) {
    const { tip, main } = made;
    return send(folder, task, { made, target: branchOf(task.key), expected: tip, base: tip ? null : main, noted: () => analysisBranch.sent(folder, { key: task.key, commit: made.commit, author }) });
  }
  return { put, putInRecord, putAgain, makeAgain: (folder, given) => write(folder, { ...given, again: true }) };
}

/** The function that writes stays in this file: the others of this service get `put`, or only the reading. */
export function createApprovals({ approvalFiles, ...ports }) {
  if (!approvalFiles?.write) return null;
  const { read: filesOf, write } = approvalFiles;
  const { project, now = () => new Date() } = ports;
  const waiting = createWaiting(ports);
  const looking = createLooking({ ...ports, filesOf, waiting, now });

  async function of(task, how) {
    const folder = project.need();
    // First: when this cannot be read, a withdrawal may be there, and no step may go on.
    const held = await waiting.read(folder, task.id);
    const { isRead, all, unclear } = await looking.answersIn(folder, task, how);
    // Its file is there: the withdrawal arrived, although nobody was told.
    const waits = held && !all.some(({ number, text }) => number !== null && text === held.text) ? [{ approval: approvalIn(held.text, { now: Infinity }).approval, valid: true, written: false }] : [];
    if (!isRead || unclear.length > 0) {
      // Nobody can judge the others, so they are left out. What this person took back counts at once, without a network too.
      if (waits.length > 0) return waits;
      throw new CommandError('approvals-not-read');
    }
    return [...all.map(({ name, approval, valid }) => ({ file: `${folderOf(task.key)}/approvals/${name}`, approval, valid })), ...waits];
  }

  /** What the platform answered last about this task, without asking it: the step must not offer on a yes that does not count. */
  const lostAsKnown = (task) => looking.lostAsKnown(project.need(), task);

  async function latest(id) {
    const task = await ports.tasks.store.read(id);
    return !task || isLocal(task) ? 'ok' : ports.analysisBranch.latest(project.need(), task.key);
  }

  const { put, putInRecord, ...restoring } = createSending({ ...ports, write, now });
  return { of, latest, lostAsKnown, ...looking.shown(of), ...createGiving({ ...ports, filesOf, now, waiting, looking }, put, createTrialAnswer({ ...ports, now, looking }, putInRecord), restoring) };
}
