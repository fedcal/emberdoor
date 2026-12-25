import { CommandError } from './command-error.mjs';

/**
 * What reaches outside the window, such as a page in the browser or a dialog of the system, only so often: more
 * than a person ever needs, and too little to cover the screen. The clock is one that never goes back.
 */
export function limited(act, { most = 5, within = 10_000, now = () => performance.now() } = {}) {
  let times = [];
  return async (...given) => {
    const at = now();
    times = times.filter((time) => at - time < within);
    if (times.length >= most) throw new CommandError('too-often');
    times = [...times, at];
    return act(...given);
  };
}
