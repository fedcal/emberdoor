/**
 * The answer of a person to a trial: `approval.v1` with a `trial` subject, one new file of the delivery record
 * (`decisions/<release>/<n>.json`, ADR-0013), and never beside the code. There is no page yet: `answerTrial(task, seen)` takes what one had before
 * it, `{ release, version, commit, answer: 'yes' | 'no' | 'withdrawn', points, reason }`, and answers as the others do.
 *
 * What is on trial comes from the port `trialNow(folder, task)`, which nobody gives yet: `{ release, version, commit, place, conditions,
 * approvers, ownWork, tip, files }`. `version` is the number of the try, `approvers` who may answer in that `place`, `tip` where the record is
 * on the platform and `files` the answers for this release, `{ name, text }`. As long as one of them is not known nothing is written.
 *
 * An empty point is never a yes: there is one for each condition, or no answer. A yes is for a version of which every point is a yes, as the page of
 * the trial is drawn (E-25): otherwise it is refused with `points`, the names of those that are a no, or that nobody tried. Who wrote the change may say yes, and it is marked. A no counts from anybody.
 */
import { CommandError } from '../../core/command-error.mjs';
import { RECORD_BRANCH } from '../../core/tasks/github-write-paths.mjs';
import { approvalIn } from '../../core/tasks/rules.mjs';
import { fileOf, refused, say, timeOf, wordsOfReason } from './approval-give.mjs';
import { isSame, nameOf } from './approval-look.mjs';

const ANSWERS = Object.freeze(['yes', 'no', 'withdrawn']);
const POINTS = Object.freeze(['yes', 'no', 'not-tried']);
const NUMBERED = /^([1-9]\d{0,5})\.json$/;
const SHA = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
/** Names of conditions that fit in one line of the dialog, which cuts at 200 characters. */
const IN_LINE = 30;

const isText = (value) => typeof value === 'string' && value !== '';
const isKnown = (trial) => Boolean(trial) && [trial.release, trial.place].every(isText) && [trial.commit, trial.tip].every((one) => SHA.test(one)) && Number.isInteger(trial.version)
  && [trial.conditions, trial.approvers, trial.files].every(Array.isArray) && trial.conditions.length > 0 && typeof trial.ownWork === 'boolean';

const isWhole = (points, conditions) => Array.isArray(points) && points.length === conditions.length && conditions.every((condition, i) => points[i]?.condition === condition && POINTS.includes(points[i].answer));

const namesOf = (points, answer) => points.filter((one) => one.answer === answer).map(({ condition }) => condition);
/** Why these points are no yes, or null. */
function whyNoYes(points) {
  const [no, notTried] = [namesOf(points, 'no'), namesOf(points, 'not-tried')];
  if (no.length > 0) return { reason: 'point-no', points: no };
  return notTried.length > 0 ? { reason: 'point-not-tried', points: notTried } : null;
}

/** The last answer of this person about this very version, or null. */
const ownLast = ({ files, commit, release }, me) => files.map(({ name, text }) => ({ number: Number(NUMBERED.exec(name)?.[1]), text })).filter(({ number, text }) => number > 0 && typeof text === 'string')
  .toSorted((one, other) => one.number - other.number).map(({ text }) => approvalIn(text, { now: Infinity }))
  .findLast(({ approval, problems }) => problems.length === 0 && isSame(approval.by, me) && approval.subject.kind === 'trial' && approval.subject.id === release && approval.subject.commit === commit)?.approval ?? null;

function whyNot({ trial, me }, { release, version, commit, answer, points }) {
  if (!isKnown(trial)) return 'trial-not-read';
  if (trial.release !== release || trial.version !== version || trial.commit !== commit) return 'changed';
  if (!me) return 'account-not-known';
  const last = ownLast(trial, me)?.answer;
  if (answer === 'withdrawn') return last === 'yes' ? null : 'no-yes';
  if (answer === 'yes' && !trial.approvers.some((one) => isSame(one, me))) return trial.approvers.length === 0 ? 'nobody' : 'not-on-the-list';
  if (!isWhole(points, trial.conditions)) return 'point-empty';
  return last === answer ? 'already' : null;
}

/** Every point that is not a yes by its name, in as many lines as it takes. */
function linesOfPoints(points) {
  const [no, notTried] = [namesOf(points, 'no'), namesOf(points, 'not-tried')];
  const listed = (key, names) => Array.from({ length: Math.ceil(names.length / IN_LINE) }, (_, i) => say(key, { points: names.slice(i * IN_LINE, (i + 1) * IN_LINE).join(', ') }));
  return [say('trial.points', { yes: points.length - no.length - notTried.length, no: no.length, notTried: notTried.length }), ...listed('trial.no.points', no), ...listed('trial.not-tried', notTried)];
}

const dialogOf = ({ task, trial: { release, version, commit, place, ownWork }, me }, { answer, points, reason }) => ({
  title: say(`trial.${answer}`, { release, version }), button: say(`trial.${answer}.do`),
  lines: [
    say('trial.what', { place, commit: commit.slice(0, 12) }), say('who', { name: nameOf(task, me) }), ...(ownWork ? [say('trial.own')] : []), ...(answer === 'withdrawn' ? [] : linesOfPoints(points)),
    ...(reason ? [say('withdraw.reason', { reason })] : []), say('trial.there', { branch: RECORD_BRANCH }), say('stated'),
  ],
});

/** `put` writes it, and is called only after the dialog. */
export function createTrialAnswer({ trialNow, askToConfirm, now, looking }, put) {
  async function situation(folder, task) {
    const [trial, me] = await Promise.all([trialNow ? trialNow(folder, task).catch(() => null) : null, looking.me(folder)]);
    return { task, trial, me };
  }
  return async function answerTrial(task, seen) {
    const folder = looking.folder();
    if (!ANSWERS.includes(seen.answer)) throw new CommandError('unexpected');
    const reason = wordsOfReason(seen.reason ?? '', { isNeeded: seen.answer === 'withdrawn' });
    const before = await situation(folder, task);
    const stop = whyNot(before, seen);
    if (stop) return refused(stop);
    const open = seen.answer === 'yes' ? whyNoYes(seen.points) : null;
    if (open) return { ...refused(open.reason), points: open.points };
    if (!await askToConfirm(dialogOf(before, { ...seen, reason }))) return { outcome: 'cancelled' };
    const { trial, me } = await situation(folder, task);
    const since = whyNot({ trial, me }, seen);
    if (since) return refused(since);
    if (!isSame(me, before.me) || trial.ownWork !== before.trial.ownWork) return refused('changed');
    const { release, version, commit, ownWork, tip, files } = trial;
    const at = now();
    const points = seen.answer === 'withdrawn' ? {} : { points: seen.points.map(({ condition, answer }) => ({ condition, answer })) };
    const text = fileOf({ schema: 'approval.v1', subject: { kind: 'trial', id: release, version, commit }, answer: seen.answer, by: { provider: me.provider, accountId: me.accountId }, ownWork, at: timeOf(at), enforcement: 'stated', ...(reason ? { reason } : {}), ...points }, at.getTime());
    const number = Math.max(0, ...files.map(({ name }) => Number(NUMBERED.exec(name)?.[1] ?? 0))) + 1;
    return put(folder, task, { record: { release, number, tip }, text, message: 'record: 1 file\n' });
  };
}
