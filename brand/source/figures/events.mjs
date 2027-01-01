/**
 * What a figure may show, and why. A pose is one of STATES. A movement is one of MOVEMENTS and has the name of its news:
 * an event of the engine, or a seat taken or freed (interface 3.2, docs/requirements/app-tasks-interfaces.md).
 * style.mjs makes every animation from this list, so one without a reason cannot be written.
 *
 * Decided on 2026-12-25: a worker that delivered stays seated until the task ends or a person takes it off the team.
 */

/** The poses, each with the cue that tells it apart with no colour and no movement. */
export const STATES = Object.freeze({
  working: 'lamp on, head down, both hands on the tool in use',
  asking: 'lamp on, one hand up',
  waiting: 'head turned to an empty tray',
  delivered: 'a sheet with a tick in the tray',
  resting: 'a cup in place of the sheet',
  stopped: 'head low, eyes down, the sheet left where it was',
  unknown: 'the whole figure pale, the sheet left where it was',
  empty: 'a chair with nobody',
});

/** `poses` is where each movement can end; what it looks like is beside it. */
export const MOVEMENTS = Object.freeze({
  /* comes to the desk and sits, at rest */
  'seat-taken': { poses: ['resting'] },
  /* starts to work, and comes to the desk first when it was not there */
  'worker-started': { poses: ['working'] },
  /* uses its tool, for 60 seconds from the last news */
  'worker-busy': { poses: ['working'] },
  /* raises a hand */
  question: { poses: ['asking'] },
  /* the hand is down again and the work goes on: a change of pose, with no gesture of its own */
  'question-closed': { poses: ['working'] },
  /* puts a ticked sheet in the tray, and a sheet goes to the other desk */
  handoff: { poses: ['delivered'] },
  /* turns to the tray and looks */
  'waiting-for-service': { poses: ['waiting'] },
  /* seated, at rest: a sip when all went well, lower shoulders when not */
  'worker-ended': { poses: ['delivered', 'resting', 'stopped', 'unknown'] },
  /* stops, and fades */
  quiet: { poses: ['unknown'] },
  /* gets up and leaves */
  'seat-freed': { poses: ['empty'] },
});

const LATE = Object.freeze(['quiet', 'question-closed']);
const ENDED = Object.freeze({ completed: 'resting', failed: 'stopped', stopped: 'stopped', 'not-known': 'unknown' });

/**
 * The pose that news gives to a worker who had the pose `before`. At its end a worker stays on its chair, with the
 * ticked sheet only if it had delivered: without a valid handoff no document is shown. Silence, or the end of a question,
 * can be told late, with the sheet already in the tray: they leave it. The room decides which news counts.
 */
export function poseAfter(news, before) {
  if (news.kind === 'worker-ended') return before === 'delivered' && news.status === 'completed' ? before : ENDED[news.status] ?? 'unknown';
  if (before === 'delivered' && LATE.includes(news.kind)) return before;
  if (news.kind === 'handoff' && news.handoff?.valid !== true) return before;
  if (news.kind === 'seat-taken' && before !== 'empty') return before;
  return Object.hasOwn(MOVEMENTS, news.kind) ? MOVEMENTS[news.kind].poses[0] : before;
}

/**
 * The walk that news asks for, or null: who is seated does not sit down again. While a worker leaves, the page still
 * draws the pose it had, with `gone`; the empty chair comes after.
 */
export function walkAfter(news, before) {
  if (before === 'empty') return news.kind === 'seat-taken' || news.kind === 'worker-started' ? 'sit' : null;
  return news.kind === 'seat-freed' ? 'leave' : null;
}
