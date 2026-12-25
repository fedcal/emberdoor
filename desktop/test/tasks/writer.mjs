/**
 * A `PlatformWriter` in memory (interface 2.2), for the tests of who writes. It sets values, one call for each, and answers rightly
 * unless a test says how a call goes, by its `what`. A list is given in turn, and the last one stays:
 *
 *   arrives    it is written, and no answer comes back: `unknown`
 *   lost       nothing arrives, and nobody can tell: `unknown`
 *   refused    the platform says no
 *   not-sent   nothing left the computer
 *   throws     the adapter breaks after it has sent
 *   waits      it is written, and the answer leaves only with `answerNow()`
 *   other      it is written as something else, and called done all the same
 *   odd        an answer that is not one of the interface
 *
 * `sent` has what reached the platform, in order, and `asked` the name of every call. `set(what, value)` is what somebody else does.
 * `settled` says whether a look can prove that nothing arrived.
 */
export const ACCOUNT = Object.freeze({ accountId: '583231', name: 'octocat' });

/** How a call ends that wrote nothing. */
const NOTHING_WRITTEN = {
  refused: { outcome: 'refused', reason: 'no-right', detail: 'platform-refused' },
  'not-sent': { outcome: 'not-sent', reason: 'program-missing' },
  lost: { outcome: 'unknown', reason: 'no-network' },
  odd: { outcome: 'perhaps', reason: 'a sentence of the platform', detail: 'A Token: gho_planted', made: 7 },
};
const KINDS = ['state', 'comment', 'create', 'assignee', 'fields', 'commit', 'branch'];
function lookedAt({ call }, value, settled) {
  if (value === call.after) return { outcome: 'done', before: call.before, readBack: value, detail: 'by-anybody' };
  return settled ? { outcome: 'not-sent', reason: 'no-network', detail: 'did-not-happen' } : { outcome: 'unknown', reason: 'no-network', detail: 'too-early' };
}

export function createStandInWriter({ provider = 'github', kinds = KINDS, steps = [{ what: 'state', after: 'Done' }], goes = {}, values = { state: 'Todo' }, account = ACCOUNT } = {}) {
  let now = { ...values };
  let who = account;
  let count = 0;
  const [sent, asked, jobs, waiting, alive] = [[], [], [], [], new Set()];
  const turns = new Map(Object.entries(goes).map(([what, how]) => [what, [how].flat()]));
  const howFor = (what) => { const left = turns.get(what) ?? ['done']; if (left.length > 1) turns.set(what, left.slice(1)); return left[0]; };
  const valueOf = (what) => now[what] ?? null;
  const arrive = ({ what, after }, value = after) => { sent.push([what, value]); now = { ...now, [what]: value }; };
  const writer = {
    provider,
    kinds,
    settled: true,
    newId: () => `w-stand-in-${String(count += 1).padStart(8, '0')}`,
    isRunning: (program) => alive.has(program),
    async plan(job) {
      asked.push('plan');
      jobs.push(structuredClone(job));
      if (writer.refuses) return { state: 'no', ...writer.refuses };
      const left = steps.slice(job.done.length).map((step) => ({ ...step, before: valueOf(step.what) }));
      if (left.every(({ what, after }) => valueOf(what) === after)) return { state: 'no', reason: 'already-so' };
      return { state: 'ready', account: who, calls: left };
    },
    async write(job, started) {
      asked.push(`write ${job.call.what}`);
      jobs.push(structuredClone(job));
      started(4711);
      const { call, call: { before, after } } = job;
      const how = howFor(call.what);
      if (Object.hasOwn(NOTHING_WRITTEN, how)) return { before, ...NOTHING_WRITTEN[how] };
      arrive(call, how === 'other' ? 'something else' : after);
      if (how === 'throws') throw new Error('gho_planted');
      if (how === 'waits') await new Promise((resolve) => { waiting.push(resolve); });
      if (how === 'arrives') return { outcome: 'unknown', before, reason: 'no-network' };
      return { outcome: 'done', before, readBack: valueOf(call.what), ...(call.makes ? { made: call.makes } : {}) };
    },
    async look(job) {
      asked.push(`look ${job.call.what}`);
      jobs.push(structuredClone(job));
      return lookedAt(job, valueOf(job.call.what), writer.settled);
    },
  };
  return Object.assign(writer, {
    sent, asked, jobs, alive,
    answerNow: () => { for (const go of waiting.splice(0)) go(); },
    set: (what, value) => { now = { ...now, [what]: value }; },
    signInAs: (other) => { who = other; },
    value: valueOf,
  });
}
