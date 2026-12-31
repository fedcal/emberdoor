/**
 * Who may approve the analysis of a task, and which of the answers in the repository count (ADR-0013, section 4). Pure: what
 * it is given was read just before. `given` is
 *
 *   rules    what the main branch says, from `taskRulesOf`
 *   me       the account of this person on the forge, or null when nobody knows
 *   email    the address that git signs with here, or null, and then `whyNoEmail` says why. `emails` has every one that git knows for them
 *   work     the versions of the analysis, `{ number, by, email }`: a version with a commit of theirs is somebody's own work
 *   task     the record
 *
 * **What is not known counts against the approval, never for it.** An address that nobody can match is another person, and
 * when it is not known who worked on the task there is a group. Without `email` nobody knows whether this person made a version
 * that has only an address, so they give no yes to it. With one, nobody knows whether another address was theirs too: in a group the yes to such a
 * version counts only with their word that they did not write it (`STATED`), which nobody checks. An answer is only *stated*: who can push can write one.
 */
const FORGE = 'github';
/** GitHub gives this address to who keeps their own private: the number is the one of the account. */
const NUMBERED = /^([1-9][0-9]*)\+[^@\s]+@users\.noreply\.github\.com$/i;

/** The word of who approves, in the `reason` of a yes. The page has it in the language of the reader. */
export const STATED = 'Stated by the approver, not checked: I did not write any version of this analysis.';

const nameOf = ({ provider, accountId }) => `${provider}:${accountId}`;
const isLocal = ({ source }) => source.provider === 'local';
const isAmong = (list, account) => list.some((one) => nameOf(one) === nameOf(account));

/** Who made a version: an account when that can be told, and otherwise somebody who has only an address. */
function writerOf({ me, email, emails = [email] }, version) {
  const number = NUMBERED.exec(version.email)?.[1];
  if (number) return nameOf({ provider: FORGE, accountId: number });
  return me && email && emails.some((one) => one.toLowerCase() === version.email.toLowerCase()) ? nameOf(me) : `mail:${version.email.toLowerCase()}`;
}

/** Whether `account` wrote one of the versions, up to the one that is asked about. */
export const isOwnWork = (given, account, until = Infinity) => given.work.some((version) => version.number <= until && writerOf(given, version) === nameOf(account));

/** The versions whose address belongs to no known account, by address. */
function unplacedIn(given, until = Infinity) {
  const found = new Map();
  for (const version of given.work) {
    const writer = writerOf(given, version);
    if (version.number <= until && writer.startsWith('mail:')) found.set(writer, { email: version.email, ...found.get(writer), versions: [...(found.get(writer)?.versions ?? []), version.number] });
  }
  return [...found.values()];
}

/** Whether nobody can say that this person did not write a version: git does not say who they are, and a version has only an address. */
export const isAuthorUnknown = ({ me, email, work }) => Boolean(me) && !email && work.some((version) => !NUMBERED.test(version.email));

/** `alone`, `group`, or `not-known`: every account of the rules, everybody who made a version, and who has the task. */
export function groupOf(given) {
  const { rules, me, work, task: { source, fields } } = given;
  const people = isLocal({ source }) ? [] : fields.assignees.read;
  // An account of one platform is never compared with one of another.
  const isComparable = people !== null && (people.length === 0 || source.provider === FORGE);
  const all = new Set([
    ...[...(rules.members ?? []), ...rules.approvers, ...(me ? [me] : [])].map(nameOf), ...work.map((version) => writerOf(given, version)),
    ...(isComparable ? people.map((accountId) => nameOf({ provider: source.provider, accountId })) : []),
  ]);
  if (all.size > 1) return 'group';
  return rules.members === null || !isComparable ? 'not-known' : 'alone';
}

function whyNot(given, { group, ownWork }) {
  const { rules, me, task } = given;
  if (!rules.wasRead) return 'rules-not-read';
  if (['damaged', 'newer'].includes(rules.state)) return 'rules-damaged';
  if (rules.approvers.length === 0) return 'nobody';
  if (!me) return 'account-not-known';
  if (isAmong(rules.approvers, me) && isAuthorUnknown(given)) return given.whyNoEmail ?? 'no-author';
  if (isLocal(task) && group !== 'alone') return 'send-first';
  if (!isAmong(rules.approvers, me)) return 'not-on-the-list';
  return ownWork && group !== 'alone' ? 'own-work' : null;
}

/** `{ may, reason, group, ownWork, unplaced }` for this person, now; `unplaced` are the versions that need their word. Whether the analysis is ready for a yes is another question. */
export function mayApprove(given) {
  const so = { group: groupOf(given), ownWork: Boolean(given.me) && isOwnWork(given, given.me) };
  const reason = whyNot(given, so);
  return { may: reason === null, reason, ...so, unplaced: unplacedIn(given) };
}

/** A wrong clock must not keep a yes alive: what stops counts also when it is dated ahead. */
const countsAhead = ({ answer }) => answer === 'no' || answer === 'withdrawn';

/** Whether an answer counts, from `approvalIn`. That it is about what is there now is for `stepOf`, which compares. */
export function judged(given, { approval, problems }) {
  const { rules, task } = given;
  if (!rules.wasRead || !approval || problems.some(({ code }) => code !== 'future' || !countsAhead(approval))) return false;
  if (!isAmong(rules.approvers, approval.by)) return false;
  if (groupOf(given) === 'alone') return true;
  const { answer, ownWork, by, reason, subject: { version } } = approval;
  if (isLocal(task) || ownWork || isOwnWork(given, by, version)) return false;
  return answer !== 'yes' || reason === STATED || unplacedIn(given, version).length === 0;
}

/** A file that is not in its form, unless it says yes of itself: it may be somebody who takes something back. */
const mayStop = ({ approval, problems }) => (!approval || problems.some(({ code }) => code !== 'future')) && approval?.answer !== 'yes';

/**
 * All the files of a folder, `{ number, name, approval, problems }` in the order of their numbers, judged: `{ all, strange, unclear }`. A name that
 * is not a number is never an answer: `strange` has those. `unclear` names what cannot be read after the yes that holds now: one of
 * them may be a withdrawal, so nobody knows whether that yes still counts.
 */
export function standing(given, files) {
  const all = files.map((file) => ({ ...file, valid: file.number !== null && judged(given, file) }));
  const isAbout = ({ kind, id }) => kind === 'analysis' && id === given.task.key;
  const at = all.findLastIndex(({ valid, approval }) => valid && isAbout(approval.subject));
  const holds = all[at]?.approval.answer === 'yes' && all[at].approval.subject.version === given.work.length;
  const named = (list) => list.map(({ name }) => name);
  return { all, strange: named(all.filter(({ number }) => number === null)), unclear: holds ? named(all.slice(at + 1).filter((file) => file.number !== null && mayStop(file))) : [] };
}

/** A `no` in one of these two sends somebody away: who writes the tests, and the security check (interface 1.4). */
const LETS_GO = Object.freeze(['code', 'customer-data']);
export const lettingGo = (touches) => LETS_GO.filter((area) => touches[area]?.answer === 'no').map((area) => ({ area, point: touches[area].point }));
