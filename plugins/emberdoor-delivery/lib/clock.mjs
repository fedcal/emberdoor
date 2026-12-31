/**
 * Facts that a platform dates later than the clock here. Node standard library only. Pure. The one place that decides what they are worth.
 *
 *   aheadOf(facts, now)       -> [{ ref, at, bad }]     everything dated that is later than `now`, at any depth
 *   clockProblem(facts, now)  -> null | { status: 'fail' | 'could-not-measure', ref, reason }
 *   clockWords(at, now)       -> how much later, in words
 *
 * One of the two clocks is wrong, and nobody here can say which. So such a fact is never left out: a bad one refuses, as it would with a
 * right clock, and a good one proves nothing yet. Bad is a failed test, a rejection, a deployment or a run that failed.
 */
const MINUTE = 60_000;
const BAD = {
  tests: (x) => x.status === 'fail',
  decisions: (x) => x.kind === 'rejected',
  deployments: (x) => x.status === 'failed',
  runs: (x) => x.ended === 'bad',
};

export function aheadOf(facts, now, under = null) {
  if (Array.isArray(facts)) return facts.flatMap((x) => aheadOf(x, now, under));
  if (!facts || typeof facts !== 'object') return [];
  const own = typeof facts.at === 'string' && facts.at > now ? [{ ref: facts.ref ?? null, at: facts.at, bad: Boolean(BAD[under]?.(facts)) }] : [];
  return [...own, ...Object.entries(facts).flatMap(([key, value]) => aheadOf(value, now, key))];
}

export function clockWords(at, now) {
  const ahead = Date.parse(at) - Date.parse(now);
  return `${ahead < MINUTE ? `${Math.ceil(ahead / 1000)} second(s)` : `${Math.ceil(ahead / MINUTE)} minute(s)`} later than the clock of this computer`;
}

export function clockProblem(facts, now) {
  const all = aheadOf(facts, now);
  const x = all.find((f) => f.bad) ?? all[0];
  if (!x) return null;
  const what = x.bad ? 'a bad result' : 'a fact, which proves nothing yet,';
  return { status: x.bad ? 'fail' : 'could-not-measure', ref: x.ref, reason: `the platform dates ${what} ${clockWords(x.at, now)}: set the clock, or run this again later` };
}
