/**
 * One entry for every file and reference a scan meets, each ending as `judged` (the judge that
 * suits its use ran), `not-judged` (identified, with the reason) or `not-read`. A clean verdict
 * needs no entry that is not read, none left open, and none that is required and not judged.
 */
const RANK = { 'not-judged': 1, judged: 2, 'not-read': 3 };

const kindOf = (file) => /\.[A-Za-z0-9]{1,8}$/.exec(file)?.[0].toLowerCase() ?? 'no extension';

export function createLedger() {
  const entries = new Map();
  const entry = (key, at) => {
    if (!entries.has(key)) entries.set(key, { at, state: null, reason: '', required: '' });
    return entries.get(key);
  };
  const end = (key, at, state, reason = '') => {
    const e = entry(key, at);
    if (!e.state || RANK[state] > RANK[e.state]) Object.assign(e, { state, reason });
  };
  return {
    met: (key, at) => { entry(key, at); },
    judged: (key, at) => end(key, at, 'judged'),
    notJudged: (key, at, reason) => end(key, at, 'not-judged', reason),
    notRead: (key, at, reason) => end(key, at, 'not-read', reason),
    /** Something that runs or is followed: left not judged, it cannot give a clean verdict. */
    require(key, at, why) { entry(key, at).required = why; },
    state: (key) => entries.get(key)?.state ?? null,
    /** Says whatever bars a clean verdict, and returns the counts. */
    settle(ctx) {
      const count = { judged: 0, 'not-judged': 0, 'not-read': 0 };
      const kinds = new Map();
      for (const e of entries.values()) {
        const say = (reason) => { if (!ctx.saidOf(e.at)) ctx.cnm(e.at, reason); };
        if (!e.state) { say('met and given no end state'); count['not-read'] += 1; continue; }
        count[e.state] += 1;
        if (e.state === 'not-read') say(e.reason);
        if (e.state === 'not-judged') {
          if (e.required) say(`${e.required}, and ${e.reason}`);
          kinds.set(kindOf(e.at.path), (kinds.get(kindOf(e.at.path)) ?? 0) + 1);
        }
      }
      return { judged: count.judged, notJudged: count['not-judged'], notRead: count['not-read'], notJudgedKinds: Object.fromEntries([...kinds].sort()) };
    },
  };
}
