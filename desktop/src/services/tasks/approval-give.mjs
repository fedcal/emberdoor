/**
 * Giving a yes and taking it back. Everything is read again before the dialog and after it, and a difference stops it. The
 * answers are `{ outcome, reason?, detail? }`:
 *
 *   done        it is written, and for a task of a platform the platform showed it
 *   cancelled   the person said no, and nothing is left
 *   refused     nothing was written, and `reason` says why
 *   waits       a withdrawal that is not where the others see it. The app is held (approval-waiting.mjs)
 *   unknown     sent, and nobody knows whether it arrived: `finish` looks, and nothing is sent twice
 */
import { CommandError } from '../../core/command-error.mjs';
import { isClean, touchesIn } from '../../core/tasks/analysis.mjs';
import { lettingGo, mayApprove } from '../../core/tasks/may-approve.mjs';
import { approvalIn } from '../../core/tasks/rules.mjs';
import { looksLikeToken } from '../../core/secrets.mjs';
import { answerOn } from '../../core/tasks/step-of.mjs';
import { textToHash } from '../../core/tasks/task.mjs';
import { isLocal, isSame, nameOf, wordsOf } from './approval-look.mjs';

const LONGEST_REASON = 500;
const SHORT = 'sha256:'.length + 12;
const say = (key, values = {}) => [`confirm.analysisApproval.${key}`, values];
export const refused = (reason, detail) => ({ outcome: 'refused', reason, ...(detail ? { detail } : {}) });
const timeOf = (date) => date.toISOString().replace(/\.\d{3}Z$/, 'Z');

/** The text of a file, only when the app's own reader takes it. */
function fileOf(approval, now) {
  const text = `${JSON.stringify(approval, null, 2)}\n`;
  if (approvalIn(text, { now }).problems.length > 0) throw new CommandError('unexpected');
  return text;
}

/** Why an answer cannot be put after what is there: something of this branch was not sent yet, or the two have parted. */
function whyNotAfter(task, found) {
  if (found.state !== 'found') return 'analysis-not-read';
  if (found.relation === 'apart' || found.unsent === null) return 'apart';
  return !isLocal(task) && found.unsent.length > 0 ? 'not-sent' : null;
}

function createYes({ analysisBranch, githubRead, digest, askToConfirm, tasks, now, waiting, looking }, put) {
  /** All of it, read now, with the first thing that stops a yes. */
  async function situation(folder, id) {
    const facts = await tasks.facts.read(id);
    if (!facts) return { stop: 'task-gone' };
    const { task, analysis, taskNow } = facts;
    const [given, found] = [await looking.judging(folder, task, { fresh: true }), await analysisBranch.read(folder, task.key)];
    const right = mayApprove(given);
    const { last, lapsed } = answerOn(facts);
    const stop = (!analysis && 'analysis-not-read') || (analysis.blocking > 0 && 'open-question') || (analysis.missing.length > 0 && 'incomplete') || right.reason
      || (facts.approvals === null && 'approvals-not-read') || (await waiting.read(folder, id) && 'withdrawal-waits') || (last?.answer === 'yes' && !lapsed && 'already')
      || (found.isMerged && 'merged') || whyNotAfter(task, found);
    return { stop: stop || null, task, taskNow, found, right, me: given.me };
  }
  const isSeen = ({ found, taskNow }, seen) => found.versions.length === seen.version && found.document === seen.document && taskNow === seen.taskNow;

  /** The text on the platform now. For a platform that is not read by itself yet, the last reading counts, and the page has its time. */
  async function whyNotThatText({ task, taskNow }) {
    if (task.source.provider !== 'github') return null;
    const read = await githubRead.read(task.id);
    if (read.state !== 'ok') return 'task-not-read';
    return digest.sha256(textToHash(read.value)) === taskNow ? null : 'task-changed';
  }
  const dialogOf = ({ task, found, right, me }) => ({
    title: say('yes', { version: found.versions.length, key: task.key }), button: say('yes.do', { version: found.versions.length }),
    lines: [
      say('what', { title: task.fields.title.read ?? '', digest: found.document.slice(0, SHORT) }), say('who', { name: nameOf(task, me) }), ...(right.ownWork ? [say('own')] : []),
      ...lettingGo(touchesIn(found.text).touches).map(({ area, point }) => say(`lets.${area}`, { point })), say(isLocal(task) ? 'yes.here' : 'yes.there'), say('stated'),
    ],
  });

  return async function approve({ id }, seen) {
    const folder = looking.folder();
    const before = await situation(folder, id);
    if (before.stop) return refused(before.stop);
    if (!isSeen(before, seen)) return refused('changed');
    const other = await whyNotThatText(before);
    if (other) return refused(other);
    if (!await askToConfirm(dialogOf(before))) return { outcome: 'cancelled' };
    const { stop, task, taskNow, found, right, me } = await situation(folder, id);
    if (stop) return refused(stop);
    if (!isSeen({ found, taskNow }, seen) || !isSame(me, before.me) || right.ownWork !== before.right.ownWork) return refused('changed');
    const [at, version] = [now(), found.versions.length];
    const subject = { kind: 'analysis', id: task.key, version, document: found.document, task: taskNow };
    const text = fileOf({ schema: 'approval.v1', subject, answer: 'yes', by: { provider: me.provider, accountId: me.accountId }, ownWork: right.ownWork, at: timeOf(at), enforcement: 'stated' }, at.getTime());
    return put(folder, task, { found, text, message: `Approve version ${version} of the analysis of ${task.key}\n`, saved: () => waiting.keepYes(folder, id, { text, words: wordsOf(task) }) });
  };
}

/** Putting a withdrawal that was agreed to where the others see it. */
function createWriting({ analysisBranch, tasks, waiting, looking }, put) {
  /** The remote has to answer for this too. What is agreed to stays, whatever happens here. */
  async function write(folder, task, { text }) {
    const wait = ({ reason, detail }) => ({ outcome: 'waits', reason, ...(detail ? { detail } : {}) });
    const [{ rules }, found] = [await looking.judging(folder, task, { fresh: true }), await analysisBranch.read(folder, task.key)];
    const reason = rules.wasRead ? whyNotAfter(task, found) : 'rules-not-read';
    if (reason) return wait({ reason });
    const { version } = JSON.parse(text).subject;
    const result = await put(folder, task, { found, text, message: `Withdraw the approval of version ${version} of the analysis of ${task.key}\n`, saved: (commit) => waiting.keep(folder, task.id, { text, commit }) });
    if (result.outcome === 'done') await waiting.remove(folder, task.id);
    if (['done', 'unknown'].includes(result.outcome)) return result;
    await waiting.keep(folder, task.id, { text });
    return wait(result.outcome === 'cancelled' ? { reason: 'cancelled' } : result);
  }
  /** The writes of this task that nobody knows about, or null when the list cannot be read. */
  const openOf = async ({ id }) => { const open = await tasks.writes.open(); return open.state === 'ok' ? open.writes.filter((one) => one.task === id && one.kind === 'commit') : null; };
  /** Looks at each of them. False when one is still not known. */
  async function settled(folder, task) {
    const open = await openOf(task);
    if (open === null) return false;
    for (const { writeId } of open) {
      const { outcome, calls } = await tasks.writes.look(writeId);
      if (outcome === 'unknown' || outcome === 'partly') return false;
      if (outcome === 'done') await analysisBranch.sent(folder, { key: task.key, commit: calls.at(-1).after, author: await analysisBranch.author(folder) });
    }
    return true;
  }
  return { write, openOf, settled };
}

function createWithdrawal({ filesOf, askToConfirm, tasks, now, waiting, looking, ...ports }, put) {
  const { write, openOf, settled } = createWriting({ ...ports, tasks, waiting, looking }, put);
  return {
    async withdraw(task, { reason }) {
      const folder = looking.folder();
      const why = String(reason).trim();
      if (why === '' || why.length > LONGEST_REASON) throw new CommandError('approval-reason');
      if (!isClean(why) || looksLikeToken(why)) throw new CommandError('approval-reason-form');
      if (await waiting.read(folder, task.id)) return refused('withdrawal-waits');
      const facts = await tasks.facts.read(task.id);
      const { last, lapsed } = facts.approvals === null ? { last: null, lapsed: null } : answerOn(facts);
      const { me } = await looking.judging(folder, task);
      const yes = last?.answer === 'yes' && isSame(last.by, me) ? last : await looking.ownYes(folder, task, last);
      if (!yes || lapsed) return refused('no-yes');
      const { version } = yes.subject;
      if (!await askToConfirm({ title: say('withdraw', { version, key: task.key }), button: say('withdraw.do'), lines: [say('withdraw.what'), say('withdraw.reason', { reason: why }), say(isLocal(task) ? 'yes.here' : 'withdraw.read'), say('withdraw.stays')] })) return { outcome: 'cancelled' };
      const at = now();
      const text = fileOf({ ...yes, answer: 'withdrawn', at: timeOf(at), reason: why }, at.getTime());
      await waiting.keep(folder, task.id, { text });
      return write(folder, task, { text });
    },
    /** Looks first, and writes again only what is proven not to be there. */
    async finish(task) {
      const folder = looking.folder();
      if (!await settled(folder, task)) return { outcome: 'unknown' };
      const held = await waiting.read(folder, task.id);
      if (!held) return { outcome: 'done' };
      const files = await filesOf(folder, task.key);
      if ((isLocal(task) ? files.here : files.there)?.some(({ text }) => text === held.text)) { await waiting.remove(folder, task.id); return { outcome: 'done' }; }
      return write(folder, task, held);
    },
    /** Only what never left this computer. */
    async drop(task) {
      const folder = looking.folder();
      if (!await waiting.read(folder, task.id)) return { outcome: 'done' };
      if ((await openOf(task))?.length !== 0) return refused('look-first');
      if (!await askToConfirm({ title: say('drop', { key: task.key }), button: say('drop.do'), lines: [say('drop.what')] })) return { outcome: 'cancelled' };
      if ((await openOf(task))?.length !== 0) return refused('look-first');
      await waiting.remove(folder, task.id);
      return { outcome: 'done' };
    },
  };
}

/** `put` writes an answer, and asks nobody: it is called only after the dialog, or for a withdrawal that was agreed to in one. */
export function createGiving(ports, put) {
  /** One at a time, so that two presses never give two answers. */
  let last = Promise.resolve();
  const inTurn = (act) => (...given) => { const done = last.then(() => act(...given)); last = done.catch(() => {}); return done; };
  const { withdraw, finish, drop } = createWithdrawal(ports, put);
  const guarded = (act) => inTurn(ports.project.changing ? ports.project.changing(act) : act);
  return { approve: guarded(createYes(ports, put)), withdraw: guarded(withdraw), finish: guarded(finish), drop: guarded(drop) };
}
