/**
 * The first version of the Emberdoor plugin whose checks this app runs. The app asks for it by this number, so it
 * has to be one that people can install: look at it before each release of the app.
 */
export const FIRST_GOOD = '0.3.5';

const numbers = (version) => version.split('.').map(Number);

/** True for a version that is known, has three numbers, and is not before the first good one. */
export function isNewEnough(version) {
  if (!/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(version ?? '')) return false;
  const [mine, needed] = [numbers(version), numbers(FIRST_GOOD)];
  const first = mine.findIndex((n, i) => n !== needed[i]);
  return first === -1 || mine[first] > needed[first];
}
