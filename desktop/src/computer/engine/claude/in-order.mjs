/**
 * The news of a run in the order in which they are true. The program says that the phase has ended, and the app reads the
 * last handoff a moment later, with another program: told as it comes, the handoff would look like work after the end, and
 * the port believes no end that is followed by work. So the end of a phase waits for one more look at the handoffs, and what
 * comes after it waits behind it. The handoffs themselves are told at once, and do not come through here.
 */
const isEnd = (news) => news?.kind === 'phase-ended' && news.status !== 'stopped';

export function inOrder({ say, look }) {
  const waiting = [];
  let looking = null;
  function pass(given) {
    if (!isEnd(given[0])) { say(...given); return; }
    waiting.unshift(given);
    looking = look().catch(() => {}).then(() => { if (looking === null) return null; looking = null; say(...waiting.shift()); return next(); });
  }
  /** Kept when nothing waits any more. */
  function next() {
    while (looking === null && waiting.length > 0) pass(waiting.shift());
    return looking;
  }
  return Object.freeze({
    say(...given) { if (looking === null) pass(given); else waiting.push(given); },
    /** Kept when all was told. `isCut`: a person waits for the end, so no look is waited for. */
    async over(isCut) {
      if (!isCut) { await looking; return; }
      looking = null;
      for (const given of waiting.splice(0)) say(...given);
    },
  });
}
