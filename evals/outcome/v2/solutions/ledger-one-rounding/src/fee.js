import { roundHalfAway } from './round.js';

/** The card fee in basis points on integer cents, rounded half away from zero. */
export function cardFee(cents, bps) {
  return roundHalfAway((cents * bps) / 10000);
}
