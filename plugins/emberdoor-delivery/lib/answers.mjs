/**
 * The answers that a person gave in the app, `approval.v1`, as facts. Pure functions. Node standard library only.
 *
 *   readAnswer(text, { kind, id }, kernel)     the approval, or null when it is none, or not one of this place
 *   trialsOf(answers, { facts, tenant, now })  { decisions, notCounted: [{ ref, code }] } for one release
 *   approvalFrom({ number, text, task, kernel, now })   { fact } for lib/facts.mjs; null when it does not count
 *
 * The answers of a trial are files of the record, decisions/<release>/<id>.json, which the app adds and nobody
 * changes. The ones to an analysis are in docs/tasks/<key>/approvals/<number>.json on the branch of the task, and
 * an adapter hands them over through `approvalFrom`.
 *
 * Who can write to the repository can write such a file, so it is always `stated`. The answer of a trial is
 * `accepted`, `rejected` or `withdrawn`, and never `approved`: production is opened by nothing that is written here.
 * A file that is no answer counts for nothing. It is listed and does not stop the record, which nobody could repair.
 *
 * A clock that is ahead must not keep a yes alive: a yes waits until its time has come, a no and a withdrawal do not.
 */
import { mayTry } from './decisions.mjs';
import { trialPlace } from './order.mjs';
import { utcSeconds } from './text.mjs';

const AHEAD_MS = 5 * 60_000;
const KINDS = Object.freeze({ yes: 'accepted', no: 'rejected', withdrawn: 'withdrawn' });

export function readAnswer(text, { kind, id }, kernel) {
  let value;
  try { value = JSON.parse(text); } catch { return null; }
  const { schema, dir } = kernel.loadSchema('approval.v1');
  const wrong = [...kernel.validate(schema, value, { schemaDir: dir }), ...kernel.contractProblems('approval.v1', value)];
  return !wrong.length && value.subject.kind === kind && value.subject.id === id ? value : null;
}

const isAhead = (approval, now) => approval.answer === 'yes' && Boolean(now) && approval.at > utcSeconds(Date.parse(now) + AHEAD_MS);

/** Why the answer does not count with the delivery file of today; null when it does. */
function whyNot(approval, { facts, tenant, now }) {
  if (!approval) return 'not-an-answer';
  if (approval.subject.commit !== facts.commit) return 'another-version';
  if (approval.answer !== 'yes') return null;
  if (isAhead(approval, now)) return 'not-yet';
  const place = trialPlace(tenant);
  if (!place) return 'place-not-known';
  if (!tenant.oneEnvironment && place.approval === 'platform') return 'held-by-platform';
  return mayTry(approval.by, place) ? null : 'not-listed';
}
/** These are no facts of this release. The others are, and the file that each step names says whether they count. */
const NO_FACT = ['not-an-answer', 'another-version', 'not-yet'];

export function trialsOf(answers = [], about) {
  const { at: cut } = about.facts;
  const read = answers.map(({ ref, approval }) => ({ ref, approval, code: whyNot(approval, about) }));
  return {
    decisions: read.filter((r) => !NO_FACT.includes(r.code)).map(({ ref, approval: { answer, by, at } }) => ({
      // A no is about this version, whatever the clock of that computer said.
      kind: KINDS[answer], trial: true, enforcement: 'stated', by, at: answer === 'no' && at < cut ? cut : at, ref,
    })),
    notCounted: read.filter((r) => r.code).map(({ ref, code }) => ({ ref, code })),
  };
}

export function approvalFrom({ number, text, task, kernel, now = null }) {
  const approval = readAnswer(text, { kind: 'analysis', id: task }, kernel);
  if (!approval || isAhead(approval, now)) return { fact: null };
  const { subject: { version, document, task: read }, answer, by, ownWork, at } = approval;
  return { fact: { number, answer, version, document, task: read, ownWork, by, at, ref: `approval/${task}/${number}` } };
}
