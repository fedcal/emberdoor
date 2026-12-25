/**
 * Everything that an approval is judged with, read together, and what the page says of it. Nothing is written here.
 *
 *   judging(folder, task, { fresh })   the `given` of core/tasks/may-approve.mjs. The rules are fetched from the platform's main branch: those who
 *                                      ask together, or within a few seconds, share one answer, and `fresh` asks again
 *   shown(of).look(task)               for the page. A thing that nobody can say is null
 */
import { changesIn } from '../../core/line-changes.mjs';
import { branchOf, touchesIn } from '../../core/tasks/analysis.mjs';
import { lettingGo, mayApprove } from '../../core/tasks/may-approve.mjs';
import { RULES_NAME, taskRulesOf } from '../../core/tasks/rules.mjs';
import { answerOn, stepOf } from '../../core/tasks/step-of.mjs';

/** The list of the tasks judges many at once, and one fetch is enough for all. Before a yes it is asked again. */
const SHARED_MS = 10_000;

export const isLocal = ({ source }) => source.provider === 'local';
export const isSame = (one, other) => Boolean(one && other) && one.provider === other.provider && one.accountId === other.accountId;
/** A name is only for the eye. An account that the record has no name for keeps its number. */
export const nameOf = (task, { provider, accountId }) => (provider === task.source.provider && task.names?.[accountId]) || accountId;
export const wordsOf = ({ fields: { title, text, conditions } }) => ({ title: title.read, text: text.read, conditions: conditions?.read ?? [] });

/** One question for all who ask together. A failure is not kept. */
function shared(ask, now) {
  let last = null;
  return function read(folder, fresh = false) {
    if (fresh || last?.folder !== folder || now().getTime() - last.at > SHARED_MS) {
      const one = { folder, at: now().getTime(), answer: ask(folder) };
      last = one;
      one.answer.catch(() => { if (last === one) last = null; });
    }
    return last.answer;
  };
}

const linesOf = ({ title, text, conditions }) => [title, text, ...conditions.map((one) => (typeof one === 'string' ? one : JSON.stringify(one)))].map((one) => one ?? '').join('\n');

/** What is different from what the yes was about: whole lines, or null when the words of then are not on this computer. */
function changeOf({ lapsed, last, found, task, yes }) {
  if (lapsed === 'analysis-changed') {
    const approved = found.versions.find(({ number }) => number === last.subject.version);
    if (!approved || approved.text === null) return null;
    const { by, at } = found.versions.at(-1);
    return { by, at, lines: changesIn(approved.text, found.text).lines };
  }
  if (lapsed !== 'task-changed' || !yes?.text.includes(last.subject.task)) return null;
  return { by: null, at: null, lines: changesIn(linesOf(yes.words), linesOf(wordsOf(task))).lines };
}

export function createLooking({ filesOf, analysisBranch, mainBranchFile, githubRead, delivery, project, tasks, waiting, now }) {
  const rulesOf = shared(async (folder) => taskRulesOf(await mainBranchFile.read(folder, RULES_NAME)), now);
  /** The account on the forge, for a task of any platform: only those count for an approval. */
  const meOf = shared(async (folder) => {
    const { state, repository } = await delivery.read(folder);
    if (state !== 'found' || !repository) return null;
    const read = await githubRead.abilities(repository);
    return read.state === 'ok' ? read.value.account : null;
  }, now);

  async function judging(folder, task, { fresh = false } = {}) {
    const [rules, me, author, found] = await Promise.all([rulesOf(folder, fresh), meOf(folder, fresh).catch(() => null), analysisBranch.author(folder), analysisBranch.read(folder, task.key)]);
    return { rules, me, email: author?.email ?? null, work: found.versions ?? [], task };
  }

  /** The last yes of this person that is on the branch, also when nobody can be asked who they are. */
  async function ownYes(folder, task, last) {
    const [yes, files] = [await waiting.yes(folder, task.id), await filesOf(folder, task.key)];
    const there = (isLocal(task) ? files.here : files.there) ?? [];
    if (!yes || (last ? last.answer !== 'yes' : false) || there.at(-1)?.text !== yes.text) return null;
    return JSON.parse(yes.text);
  }

  const shown = (of) => ({
    async look(task) {
      const folder = project.need();
      const found = await analysisBranch.read(folder, task.key);
      if (found.state !== 'found') return { state: found.state };
      const [given, facts, held, open] = [await judging(folder, task), await tasks.facts.read(task.id), await waiting.read(folder, task.id).catch(() => null), await tasks.writes.open()];
      const { last, lapsed, notValid } = answerOn(facts);
      const own = await ownYes(folder, task, last);
      const yes = await waiting.yes(folder, task.id);
      const right = mayApprove(given);
      const person = (account) => ({ name: nameOf(task, account), isMe: isSame(account, given.me) });
      return {
        state: 'found', isLocal: isLocal(task), version: found.versions.length, document: found.document, taskNow: facts.taskNow, path: found.path, branch: branchOf(task.key), readAt: task.readAt,
        isMerged: found.isMerged, isSent: isLocal(task) || (Boolean(found.there) && found.unsent?.length === 0), step: stepOf(facts).step,
        gaps: facts.analysis && { open: facts.analysis.blocking, missing: facts.analysis.missing }, language: found.language, letting: lettingGo(touchesIn(found.text).touches),
        right, me: given.me && nameOf(task, given.me), approvers: given.rules.wasRead ? given.rules.approvers.map(person) : null, rules: given.rules.state,
        isRead: facts.approvals !== null, notValid, lapsed,
        last: last && { answer: last.answer, ...person(last.by), at: last.at, version: last.subject.version, document: last.subject.document, ownWork: last.ownWork, reason: last.reason ?? null },
        change: last && lapsed ? changeOf({ lapsed, last, found, task, yes }) : null,
        canWithdraw: !held && (facts.approvals === null ? own !== null : last?.answer === 'yes' && !lapsed && (isSame(last.by, given.me) || own !== null)),
        waits: held ? { reason: JSON.parse(held.text).reason ?? '' } : null,
        isUnknown: open.state !== 'ok' || open.writes.some((one) => one.task === task.id && one.kind === 'commit'),
      };
    },
  });
  return { folder: () => project.need(), judging, shown, ownYes };
}
