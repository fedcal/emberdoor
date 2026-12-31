import { roundHalfAway } from './round.js';

/** The commission in basis points on integer cents, rounded half away from zero. */
export function commission(cents, bps) {
  return roundHalfAway((cents * bps) / 10000);
}
