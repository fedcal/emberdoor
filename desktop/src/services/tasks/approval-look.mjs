/**
 * Everything that an approval is judged with, read together, and what the page says of it. Nothing is written here.
 *
 *   judging(folder, task, { fresh })   the `given` of core/tasks/may-approve.mjs. The rules are fetched from the platform's main branch: those who
 *                                      ask together, or within a few seconds, share one answer, and `fresh` asks again
 *   shown(of).look(task, { ask })      for the page. A thing that nobody can say is null. It says at once what this computer knows; with `ask` the
 *                                      platform is asked first for the answers of the task, which can take as long as its network does
 *   lost(folder, task, { fresh })      why no yes counts now, whatever is known here: `answers-gone`, `analysis-gone` (latest-branches.mjs), or null.
 *                                      It is the last real answer: a question that nobody answered takes nothing away. `fresh` is for a press, which
 *                                      always asks again. `lostAsKnown` asks nobody
 */
import { markBetween, withoutMark } from '../../core/tasks/byte-order-mark.mjs';
import { changesIn } from '../../core/line-changes.mjs';
import { branchOf, folderOf, readAnalysis, touchesIn } from '../../core/tasks/analysis.mjs';
import { isAuthorUnknown, lettingGo, mayApprove, standing, STATED } from '../../core/tasks/may-approve.mjs';
import { approvalIn, isClockBehind, RULES_NAME, taskRulesOf } from '../../core/tasks/rules.mjs';
import { answerOn, lackingFor } from '../../core/tasks/step-of.mjs';
import { APPROVE } from '../../core/tasks/steps.mjs';
import { shared } from './shared.mjs';

/** How a record names a part of the text that has no words, such as a picture on Jira. */
const PART_OF_TEXT = 'text: ';

export const isLocal = ({ source }) => source.provider === 'local';
export const isSame = (one, other) => Boolean(one && other) && one.provider === other.provider && one.accountId === other.accountId;
/** Whether a write is on the branch of the analysis, and not on another one of the same task, or in the delivery record. */
export const isAnswerTo = ({ key }, { kind, target }) => kind === 'commit' && target === branchOf(key);
/** A name is only for the eye. An account that the record has no name for keeps its number. */
const nameIn = (task, { provider, accountId }) => (provider === task.source.provider && task.names?.[accountId]) || null;
export const nameOf = (task, account) => nameIn(task, account) ?? account.accountId;
export const wordsOf = ({ fields: { title, text, conditions } }) => ({ title: title.read, text: text.read, conditions: conditions?.read ?? [] });

/** Why an answer cannot be put after what is there: something of this branch was not sent yet, or the two have parted. */
export function whyNotAfter(task, found) {
  if (found.state !== 'found') return 'analysis-not-read';
  if (found.relation === 'apart' || found.unsent === null) return 'apart';
  return !isLocal(task) && found.unsent.length > 0 ? 'not-sent' : null;
}

/** The first thing that stops a yes, or null. The page and the press ask the same question. */
export function whyNotYes({ facts, found, right, isHeld, lost = null }) {
  const { task, analysis, approvals } = facts;
  if (!analysis) return 'analysis-not-read';
  const { last, lapsed, answers } = answerOn(facts);
  const rows = [
    [analysis.blocking > 0, 'open-question'], [analysis.missing.length > 0, 'incomplete'], [analysis.approvable !== true, 'not-certain'], [!right.may, right.reason], [approvals === null, 'approvals-not-read'],
    [isHeld, 'withdrawal-waits'], [lost !== null, lost], [isClockBehind(last, Date.now()), 'clock-behind'], [lackingFor(APPROVE, facts, answers).length > 0, 'facts-not-read'], [last?.answer === 'yes' && !lapsed, 'already'], [found.isMerged, 'merged'],
  ];
  return rows.find(([is]) => is)?.[1] ?? whyNotAfter(task, found);
}

/** The first words of three parts, for the card of the version. What the document does not say is null. */
function briefOf({ text, language }) {
  const said = readAnalysis(text, { language });
  const wordsIn = (id) => { const one = said.ok && said.sections.find((part) => part.id === id && part.state === 'there'); return one ? text.slice(one.body, one.to).trim().split(/\r?\n[ \t]*\r?\n/)[0] : null; };
  return { outcome: wordsIn('outcome'), estimate: wordsIn('estimate'), outside: wordsIn('outside') };
}

const linesOf = ({ title, text, conditions }) => [title, text, ...conditions.map((one) => (typeof one === 'string' ? one : JSON.stringify(one)))].map((one) => one ?? '').join('\n');

/** What is different from what the yes was about: whole lines, or null when the words of then are not on this computer. */
function changeOf({ lapsed, last, found, task, yes, digest }) {
  if (lapsed === 'analysis-changed') {
    const approved = found.versions.find(({ number }) => number === last.subject.version);
    // A number can be of another text: what is shown as before is what was approved, or nothing.
    if (!approved || approved.text === null || digest.sha256(approved.text) !== last.subject.document) return null;
    const { by, at } = found.versions.at(-1);
    return { by, at, mark: markBetween(approved.text, found.text), lines: changesIn(withoutMark(approved.text), withoutMark(found.text)).lines };
  }
  if (lapsed !== 'task-changed' || !yes?.text.includes(last.subject.task)) return null;
  return { by: null, at: null, mark: null, lines: changesIn(linesOf(yes.words), linesOf(wordsOf(task))).lines };
}

/** The address of this person, or why there is none: a git that did not answer never makes them somebody who is not the author. */
async function emailOf(analysisBranch, folder) {
  try {
    const author = await analysisBranch.author(folder);
    return author ? { email: author.email, emails: author.emails ?? [author.email] } : { email: null, whyNoEmail: 'no-author' };
  } catch { return { email: null, whyNoEmail: 'author-not-read' }; }
}

/** Every file of the answers, judged (`standing` in core/tasks/may-approve.mjs). `isRead` is false when nobody can judge them. */
const createAnswers = ({ filesOf, now }, judging) => async function answersIn(folder, task, how) {
  const files = await filesOf(folder, task.key);
  const there = (isLocal(task) ? files.here : files.there) ?? [];
  const onMain = files.onMain ?? [];
  if (there.length === 0) return { isRead: files.state === 'ok', all: [], strange: [], unclear: [], onMain };
  const given = await judging(folder, task, how);
  const read = there.map((file) => ({ ...file, ...(file.text === null ? { approval: null, problems: [] } : approvalIn(file.text, { now: now().getTime() })) }));
  // Of an answer of this person nobody can say whether it is to their own work, when git does not say who they are.
  const isOwn = isAuthorUnknown(given) && read.some(({ approval }) => isSame(approval?.by, given.me));
  return { isRead: files.state === 'ok' && given.rules.wasRead && !isOwn, onMain, ...standing(given, read) };
};

/**
 * Whether on the main branch, by itself, a yes to what `last` is about holds: then it takes a withdrawal there to end it, and that one is on
 * the branch of the analysis alone until somebody merges it.
 */
function isYesAloneOnMain(facts, last, onMain) {
  if (!last || !['yes', 'withdrawn'].includes(last.answer)) return false;
  const approvals = (facts.approvals ?? []).filter(({ file }) => onMain.some((name) => file?.endsWith(`/${name}`)));
  const { last: there } = answerOn({ ...facts, approvals, analysis: null });
  return there?.answer === 'yes' && JSON.stringify(there.subject) === JSON.stringify(last.subject);
}

/** The last yes of this person that is on the branch, also when nobody can be asked who they are. */
const createOwnYes = ({ filesOf, waiting }) => async function ownYes(folder, task, last) {
  const [yes, files] = [await waiting.yes(folder, task.id), await filesOf(folder, task.key)];
  const there = (isLocal(task) ? files.here : files.there) ?? [];
  if (!yes || (last ? last.answer !== 'yes' : false) || there.at(-1)?.text !== yes.text) return null;
  return JSON.parse(yes.text);
};

/** The words of `latest` that are an answer of the platform; every other one says that nobody could ask. */
const ANSWERS = Object.freeze({ ok: null, gone: 'answers-gone', 'analysis-gone': 'analysis-gone' });

/** `lost` asks the platform, and `lostAsKnown` says what it answered last. */
function createLost(analysisBranch, now) {
  /** The last real answer about each task: without a network what was lost stays lost. */
  const heard = new Map();
  /** That it could not be asked is shared as well: a page that is read again would wait for the same network each time. */
  const askedOf = shared(async (id) => {
    const state = await analysisBranch.latest(...JSON.parse(id)).catch(() => 'not-fetched');
    const isAnswer = Object.hasOwn(ANSWERS, state);
    if (isAnswer) heard.set(id, ANSWERS[state]);
    return isAnswer;
  }, now, () => true);
  const idOf = (folder, task) => JSON.stringify([folder, task.key]);
  const lostAsKnown = (folder, task) => (isLocal(task) ? null : heard.get(idOf(folder, task)) ?? null);
  /** `{ lost, isAnswered }` of a question that is asked now. */
  const ask = async (folder, task, { fresh = false } = {}) => {
    const isAnswered = isLocal(task) || await askedOf(idOf(folder, task), fresh);
    return { lost: lostAsKnown(folder, task), isAnswered };
  };
  return { ask, lost: async (folder, task, how) => (await ask(folder, task, how)).lost, lostAsKnown };
}

/**
 * What the page is made of, all of one moment. A question to the platform, a press, or the person's own git can move the branches while this reads:
 * then the version of before would stand beside the answers of after, so it is read again. After a few times the last one is taken.
 */
const createTogether = ({ analysisBranch, tasks, waiting }, { judging, answersIn }) => async function together(folder, task, left = 3) {
  const found = await analysisBranch.read(folder, task.key);
  if (found.state !== 'found') return { found };
  const [given, facts, held, open] = [await judging(folder, task), await tasks.facts.read(task.id), await waiting.read(folder, task.id).catch(() => null), await tasks.writes.open()];
  const read = { found, given, facts, held, open, answers: await answersIn(folder, task) };
  const placeOf = ({ commit, here, there, start }) => JSON.stringify([commit, here, there, start]);
  const isOneMoment = placeOf(await analysisBranch.read(folder, task.key)) === placeOf(found) && (!facts?.analysis || facts.analysis.document === found.document);
  return isOneMoment || left <= 1 ? read : together(folder, task, left - 1);
};

export function createLooking({ digest, filesOf, analysisBranch, mainBranchFile, githubRead, delivery, project, tasks, waiting, now }) {
  const rulesOf = shared(async (folder) => taskRulesOf(await mainBranchFile.read(folder, RULES_NAME)), now, (rules) => rules.wasRead);
  /** The account on the forge, for a task of any platform: only those count for an approval. */
  const meOf = shared(async (folder) => {
    const { state, repository } = await delivery.read(folder);
    if (state !== 'found' || !repository) return null;
    const read = await githubRead.abilities(repository);
    return read.state === 'ok' ? read.value.account : null;
  }, now, (me) => me !== null);

  async function judging(folder, task, { fresh = false } = {}) {
    const [rules, me, author, found] = await Promise.all([rulesOf(folder, fresh), meOf(folder, fresh).catch(() => null), emailOf(analysisBranch, folder), analysisBranch.read(folder, task.key)]);
    return { rules, me, ...author, work: found.versions ?? [], task };
  }

  const answersIn = createAnswers({ filesOf, now }, judging);
  const ownYes = createOwnYes({ filesOf, waiting });
  const { ask: askLost, lost, lostAsKnown } = createLost(analysisBranch, now);
  const together = createTogether({ analysisBranch, tasks, waiting }, { judging, answersIn });
  const shown = (of) => ({
    async look(task, { ask = false } = {}) {
      const folder = project.need();
      // First: what the platform has now is what all the rest is read from.
      const { lost: gone, isAnswered } = ask ? await askLost(folder, task) : { lost: lostAsKnown(folder, task), isAnswered: true };
      const read = await together(folder, task);
      if (read.found.state !== 'found') return { state: read.found.state };
      const { found, given, facts, held, open, answers: { strange, unclear, onMain } } = read;
      const { last, lapsed, notValid } = answerOn(facts);
      const own = await ownYes(folder, task, last);
      const yes = await waiting.yes(folder, task.id);
      const right = mayApprove(given);
      const person = (account) => ({ name: nameIn(task, account), account: account.accountId, isMe: isSame(account, given.me) });
      return {
        state: 'found', isLocal: isLocal(task), version: found.versions.length, document: found.document, taskNow: facts.taskNow, path: found.path, folder: `${folderOf(task.key)}/approvals`, branch: branchOf(task.key), hasUnseen: task.unread.some((one) => one.startsWith(PART_OF_TEXT)), readAt: task.readAt ?? null, brief: briefOf(found),
        stop: whyNotYes({ facts, found, right, isHeld: Boolean(held), lost: gone }),
        gaps: facts.analysis && { open: facts.analysis.blocking, missing: facts.analysis.missing }, letting: lettingGo(touchesIn(found.text).touches),
        right, me: given.me && person(given.me), approvers: given.rules.wasRead ? given.rules.approvers.map(person) : null, rules: given.rules.state,
        isRead: facts.approvals !== null && (!held || given.rules.wasRead), notValid, strange, unclear, lapsed,
        last: last && { answer: last.answer, ...person(last.by), at: last.at, version: last.subject.version, document: last.subject.document, ownWork: last.ownWork, isStated: last.reason === STATED, reason: last.reason === STATED ? null : last.reason ?? null },
        change: last && lapsed ? changeOf({ lapsed, last, found, task, yes, digest }) : null,
        canWithdraw: !held && (facts.approvals === null ? own !== null : last?.answer === 'yes' && !lapsed && (isSame(last.by, given.me) || own !== null)),
        lost: gone, isSilent: !isAnswered, asks: !ask && !isLocal(task), toMerge: !gone && !held && !isLocal(task) && isYesAloneOnMain(facts, last, onMain),
        waits: held ? { reason: JSON.parse(held.text).reason ?? '' } : null,
        isUnknown: open.state !== 'ok' || open.writes.some((one) => one.task === task.id && isAnswerTo(task, one)),
      };
    },
  });
  return { folder: () => project.need(), me: (folder) => meOf(folder, true).catch(() => null), judging, answersIn, shown, ownYes, lost, lostAsKnown };
}
