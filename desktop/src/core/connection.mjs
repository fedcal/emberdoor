/**
 * The state of a platform, `{ state, why, checkedAt }`. "Connected" needs a check that was made on this computer and
 * that passed: a value typed in the configuration is not one, and neither is a person who says so.
 *
 * Two kinds of check exist. The product itself: the plugin has to be there and on, and its own checks have to pass in
 * this project. A platform with a program that signs in by itself: that program is asked, with the command that its
 * guide gives. Where the command of the guide needs a token in a variable the app makes no check, because it never
 * handles one: the person runs the command.
 */
import { FIRST } from './guides.mjs';

/** The commands this app may start, by guide. One counts only while the guide gives the very same words. */
export const CHECKS = Object.freeze({
  github: Object.freeze({ program: 'gh', args: Object.freeze(['auth', 'status']) }),
  gitlab: Object.freeze({ program: 'glab', args: Object.freeze(['auth', 'status']) }),
});

/** The command that the app can run for a guide, as the guide writes it, or null. */
export function checkOf(guide) {
  if (!guide || !Object.hasOwn(CHECKS, guide.id)) return null;
  const { program, args } = CHECKS[guide.id];
  const mine = [program, ...args].join(' ');
  const given = guide.sections.filter(({ part }) => part === 'check').flatMap(({ items }) => items).flatMap(({ commands }) => commands);
  return given.some(({ run }) => run === mine) ? mine : null;
}

const PASSED = { state: 'connected', why: 'check-passed' };
const FAILED = { state: 'not-connected', why: 'check-failed' };
const NO_PROGRAM = { state: 'unchecked', why: 'check-program' };
const UNFINISHED = { state: 'unchecked', why: 'check-unfinished' };
const RESULTS = [PASSED, FAILED, NO_PROGRAM, UNFINISHED];

/** What the end of the program means: only its exit code is looked at. `result` is null when there is no such program. */
export function resultOf(result) {
  if (result === null) return NO_PROGRAM;
  return { 0: PASSED, 1: FAILED }[result.code] ?? UNFINISHED;
}

/** Whether this is a result that a check gives, with the time when it was made. */
const isResult = (value) => typeof value?.checkedAt === 'string' && RESULTS.some(({ state, why }) => value.state === state && value.why === why);
export const isConnected = (value) => isResult(value) && value.state === PASSED.state;

const AFTER_CHECKS = {
  passed: { state: 'connected', why: 'checks-passed' },
  failed: { state: 'not-connected', why: 'checks-failed' },
  'not-set-up': { state: 'not-connected', why: 'checks-not-set-up' },
};

function ofProduct({ project, programs, doctor }) {
  if (!project || !programs) return { state: 'unchecked', why: 'no-project' };
  const { state, enabled } = programs.emberdoor;
  if (state === 'absent') return { state: 'not-connected', why: 'plugin-absent' };
  if (state !== 'found') return { state: 'unchecked', why: programs.emberdoor.reason === 'timeout' ? 'claude-late' : 'no-claude' };
  if (programs.emberdoor.elsewhere) return { state: 'not-connected', why: 'plugin-elsewhere' };
  if (enabled === false) return { state: 'not-connected', why: 'plugin-off' };
  if (enabled !== true) return { state: 'unchecked', why: 'plugin-unknown' };
  if (!doctor || doctor.verdict === 'not-run') return { state: 'unchecked', why: 'checks-not-run' };
  const after = Object.hasOwn(AFTER_CHECKS, doctor.verdict) ? AFTER_CHECKS[doctor.verdict] : { state: 'unchecked', why: 'checks-unclear' };
  return { ...after, checkedAt: doctor.at ?? null };
}

/**
 * The word of the sentence for `why`. A platform that has a part of its own in this build, by the name of its guide, is read by the
 * app with a key of which it knows only the name: then "never handles a token" would not be the whole truth.
 */
export function whyShown(id, why, parts, project) {
  // The check is offered only with a project open: without one, nothing is said about "this project".
  if (why === 'check-not-made' && !project) return 'check-needs-project';
  return why === 'no-check' && parts.some((part) => part.id === id) ? 'by-key-name' : why;
}

/** For a guide by its id, from what the window knows. `checkedAt` is null when no check was made. */
export function connectionOf(id, known) {
  if (id === FIRST) return { checkedAt: null, ...ofProduct(known) };
  const made = known.connections?.[id];
  if (isResult(made)) return { state: made.state, why: made.why, checkedAt: made.checkedAt };
  const guide = known.guides?.guides.find((one) => one.id === id);
  return { state: 'unchecked', why: checkOf(guide) ? 'check-not-made' : 'no-check', checkedAt: null };
}
