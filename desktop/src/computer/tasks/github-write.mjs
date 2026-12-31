/**
 * The calls that change something on GitHub, as a `PlatformWriter` (interface 2.2): issues, the state in a Project, new branches
 * and commits. Merges, deployments and the main branch are other files. It keeps nothing and asks nobody: who calls it,
 * src/services/tasks/writes.mjs, has shown the change and has the yes.
 *
 * GitHub has no key against repetition. So before a call its thing is read, and after it too; and `look` says that nothing
 * arrived only when five minutes have passed, both clocks agree, and the platform shows the thing untouched since before the
 * first attempt. **What GitHub gives no time for can never be proven missing**: a comment, a new task, a branch, a commit and a
 * place in a Project may have been there and be gone again. Those are found, or stay unknown until a person looks. One limit of
 * the proof is left: a request that a network holds back for longer than that is written later.
 */
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { GITHUB_KINDS, isGithubChange, numberIn, pathsIn } from '../../core/tasks/github-write-paths.mjs';
import { isSettled } from '../../core/tasks/write-rules.mjs';
import { createGitObjects } from './git-objects.mjs';
import { createGithubCalls } from './github-calls.mjs';
import { planOf } from './github-plan.mjs';
import { THINGS } from './github-things.mjs';
import { isRunning, ownWriter } from './program.mjs';

/** After so long in one run nothing more is sent, so that it is known when an attempt can no longer arrive. */
const SEND_BY_MS = 90_000;
const CLOCKS_MS = 60_000;
/** From how long before the first attempt to look: more than the clocks may differ. */
const LOOK_BACK_MS = 2 * CLOCKS_MS;
/** The platform may show a change a moment later: it is read again, never sent again. */
const PAUSES_MS = [1000, 2000];

const answer = (outcome, { reason, detail } = {}, more = {}) => ({ outcome, ...(reason ? { reason } : {}), ...(detail ? { detail } : {}), ...more });

async function whoIs({ calls, paths }) {
  const { ok, body, ...failure } = await calls.get(paths.me);
  if (!ok) return { ok, ...failure };
  return Number.isSafeInteger(body?.id) && typeof body.login === 'string' ? { ok, account: { accountId: String(body.id), name: body.login } } : calls.odd;
}
const isSameAccount = (one, other) => one.accountId === other.accountId && one.name === other.name;

/** What was read back is not what was sent. When the value itself is right, `differs` says what else is not. */
const notAsSent = ({ value, differs }, { after }) => ({ reason: 'changed', detail: (value === after && differs) || 'read-back-differs' });

/** The value after a call, read until it is as asked or the pauses are over. */
async function readBack(at, thing, made, wait) {
  for (let turn = 0; ; turn += 1) {
    const now = await (thing.back ? thing.back(at, made) : thing.read(at));
    if (turn === PAUSES_MS.length || (now.ok && now.value === at.call.after && !now.differs)) return now;
    await wait(PAUSES_MS[turn]);
  }
}

/** Why the thing cannot be sent now, as an answer, or null. Nothing has left the computer here. */
function whyNotSend(at, now, elapsed) {
  const { before, after, what } = at.call;
  if (!now.ok) return answer('not-sent', now);
  if (elapsed() > SEND_BY_MS) return answer('not-sent', { reason: 'stopped', detail: 'too-late' });
  if (at.calls.apart() > CLOCKS_MS) return answer('not-sent', { reason: 'unexpected-answer', detail: 'clocks-differ' });
  // A new item of a Project may get a status by itself, between the call before and this one.
  return now.value === before || now.value === after || what === 'status' ? null : answer('not-sent', { reason: 'changed', detail: 'changed-by-another' }, { before: now.value });
}

async function sendAndRead(at, thing, now, { started, wait }) {
  const sent = await thing.send(at, now, started);
  if (sent.arrived !== 'yes') return answer({ never: 'not-sent', refused: 'refused' }[sent.arrived] ?? 'unknown', sent, { before: now.value });
  const made = thing.madeIn ? thing.madeIn(sent.body) : undefined;
  if (made === null) return answer('unknown', at.calls.odd, { before: now.value });
  const back = await readBack(at, thing, made, wait);
  const seen = { before: now.value, ...(made ?? back.made ? { made: made ?? back.made } : {}) };
  if (!back.ok) return answer('unknown', back, seen);
  const who = await whoIs(at);
  if (!who.ok) return answer('unknown', who, seen);
  if (!isSameAccount(who.account, at.account) || (back.by ?? at.account.accountId) !== at.account.accountId) return answer('unknown', { reason: 'changed', detail: 'other-account' }, seen);
  return back.value === at.call.after && !back.differs ? answer('done', {}, { ...seen, readBack: back.value }) : answer('unknown', notAsSent(back, at.call), { ...seen, readBack: back.value });
}

/** What the platform shows after an attempt without a clear answer. `not-sent` only with the whole proof. */
function verdict(at, now, { sentAt, clock }) {
  const unknown = (reason, detail, more) => answer('unknown', { reason, detail }, more);
  if (!now.ok) return answer('unknown', now);
  const seen = { ...(now.made ? { made: now.made } : {}), readBack: now.value };
  // Only looked for by its words, its account and its time: never enough to say that one of them is it.
  if (now.candidates) {
    if (now.detail) return unknown('unexpected-answer', now.detail, { candidates: now.candidates });
  } else if (now.value === at.call.after) return answer('done', { detail: 'by-anybody' }, seen);
  else if (now.value !== at.call.before) return unknown('changed', 'changed-by-another', seen);
  if (!sentAt || !isSettled([sentAt.last], clock())) return unknown('no-network', 'too-early');
  if (at.calls.apart() > CLOCKS_MS) return unknown('unexpected-answer', 'clocks-differ');
  if (now.changedAt === undefined) return unknown('no-network', 'not-seen');
  // It is as before, and was touched since: somebody may have put it back.
  if (!(Date.parse(now.changedAt) < Date.parse(sentAt.first) - LOOK_BACK_MS)) return unknown('changed', 'changed-since');
  return answer('not-sent', { reason: 'no-network', detail: 'did-not-happen' });
}

/** Of a call whose answer had a number: it did arrive, so what is asked is only whether it is still as it was sent. */
function verdictOfMade(at, back, made) {
  if (!back.ok) return answer('unknown', back, { made });
  const seen = { made, readBack: back.value };
  if (back.by !== at.account.accountId) return answer('unknown', { reason: 'changed', detail: 'other-account' }, seen);
  return back.value === at.call.after && !back.differs ? answer('done', {}, seen) : answer('unknown', notAsSent(back, at.call), seen);
}

/** `startProgram`, `now`, `wait` and `git` are for the tests. */
export function createGithubWrite(given, { startProgram, now, wait, git = createGitObjects(given, { startProgram }) } = {}) {
  return createWriter(given, { kinds: GITHUB_KINDS, things: THINGS, isChange: isGithubChange, plan: planOf, numberOf: numberIn }, { startProgram, now, wait, git });
}

/**
 * The one way of writing on GitHub, for the files that bring their own kinds: `things` as in github-things.mjs, `isChange`
 * for the closed form, `plan(at)` as `planOf` of github-plan.mjs, and `numberOf(target, place)`.
 */
export function createWriter(given, { kinds, things, isChange, plan, numberOf }, { startProgram, now: clock = () => new Date(), wait = sleep, git } = {}) {
  const gh = ownWriter('gh', given, startProgram);
  const begin = ({ change, call, done, account, known = [] }) => ({
    known,
    calls: createGithubCalls({ gh, now: clock }), paths: pathsIn(change.place), change, call, done, account, git, number: numberOf(change.target, change.place), project: () => given.project.folder(),
  });
  return Object.freeze({
    provider: 'github',
    kinds,
    newId: () => `w-${randomUUID()}`,
    isRunning,
    async plan({ change, done, task }) {
      if (!isChange(change)) return { state: 'no', reason: 'not-allowed', detail: 'bad-change' };
      const at = begin({ change, done });
      const who = await whoIs(at);
      const planned = who.ok ? await plan({ ...at, account: who.account, task }) : who;
      return planned.ok ? { state: 'ready', account: who.account, calls: planned.calls } : { state: 'no', reason: planned.reason, ...(planned.detail ? { detail: planned.detail } : {}) };
    },
    async write(job, started) {
      const at = begin(job);
      const thing = things[job.call.what];
      const begun = clock().getTime();
      const who = await whoIs(at);
      if (!who.ok) return answer('not-sent', who);
      if (!isSameAccount(who.account, job.account)) return answer('not-sent', { reason: 'changed', detail: 'other-account' });
      const now = thing.read ? await thing.read(at) : { ok: true, value: null };
      const stopped = whyNotSend(at, now, () => clock().getTime() - begun);
      if (stopped) return stopped;
      if (thing.read && now.value === job.call.after) return answer('done', { detail: 'by-anybody' }, { before: now.value, readBack: now.value, ...(now.made ? { made: now.made } : {}) });
      return sendAndRead(at, thing, now, { started, wait });
    },
    async look(job) {
      const at = begin(job);
      const { sentAt, call: { made } } = job;
      const thing = things[job.call.what];
      // Another account may not see what this one wrote.
      const who = await whoIs(at);
      if (!who.ok) return answer('unknown', who);
      if (!isSameAccount(who.account, job.account)) return answer('unknown', { reason: 'changed', detail: 'other-account' });
      if (made && thing.back) return verdictOfMade(at, await thing.back(at, made), made);
      const since = Date.parse(sentAt?.first ?? clock().toISOString()) - LOOK_BACK_MS;
      return verdict(at, await (thing.find ? thing.find(at, since) : thing.read(at)), { sentAt, clock });
    },
  });
}
