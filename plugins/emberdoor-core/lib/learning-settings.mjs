/**
 * The `learning` settings (ROADMAP M102). Pure, no imports: the kernel reads its defaults and its rule
 * from here, and lib/strictest.mjs its merge.
 *
 *   correctionSessions  the same harmless preference in this many sessions becomes a fact with no review;
 *                       0, the default, never (D72, lib/learning.mjs)
 *   overrideSessions    the same gate override in this many sessions becomes a candidate to review; 0 never
 *   sessionRecap        keep a recap of each session, ids and counts only. It is never injected (D71)
 *   recapDays           how long a recap is kept
 *   importMaxBytes      the largest bundle of facts `emberdoor memory import` reads (Q61 gave no figure)
 *   transcripts         let `emberdoor memory recall` search this project's session transcripts on this
 *                       machine (D74). Off until a person turns it on: they hold everything that was typed
 */
export const LEARNING_DEFAULTS = Object.freeze({
  correctionSessions: 0, overrideSessions: 3, sessionRecap: true, recapDays: 90, importMaxBytes: 262144, transcripts: false,
});

// 1 is refused: what happened once is not repeated, and a correction would reach memory unreviewed.
const sessions = (v) => Number.isInteger(v) && (v === 0 || v >= 2);
const RULES = {
  correctionSessions: sessions, overrideSessions: sessions, sessionRecap: (v) => typeof v === 'boolean', transcripts: (v) => typeof v === 'boolean',
  recapDays: (v) => Number.isInteger(v) && v >= 1, importMaxBytes: (v) => Number.isInteger(v) && v >= 1 && v <= 16 * 1024 * 1024,
};

export const LEARNING_RULE = Object.freeze({
  check: (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && Object.entries(v).every(([k, x]) => Object.hasOwn(RULES, k) && RULES[k](x)),
  expected: 'an object of the form { "correctionSessions": 3, "overrideSessions": 3, "sessionRecap": true, "recapDays": 90, "importMaxBytes": 262144, "transcripts": false } (sessions: a whole number of 2 or more, or 0 to switch it off)',
});

export const learningSettings = (cfg) => ({ ...LEARNING_DEFAULTS, ...cfg?.learning });

/** Several folders govern one place: nothing is learned, kept or read that one of them switches off. */
export function strictestLearning(cfgs) {
  const all = cfgs.map(learningSettings);
  const latest = (key) => { const n = all.map((l) => l[key]); return n.includes(0) ? 0 : Math.max(...n); };
  const least = (key) => Math.min(...all.map((l) => l[key]));
  return {
    correctionSessions: latest('correctionSessions'), overrideSessions: latest('overrideSessions'),
    sessionRecap: all.every((l) => l.sessionRecap), recapDays: least('recapDays'), importMaxBytes: least('importMaxBytes'),
    transcripts: all.every((l) => l.transcripts),
  };
}
