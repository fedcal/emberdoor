/**
 * The last version of the Foundry plugin that is too old for this app to run its checks. The app needs a
 * later one, and asks the person to update. Before each release of the app, look at whether it has to grow.
 */
export const LAST_TOO_OLD = '0.3.4';

const numbers = (version) => version.split('.').map(Number);

/** True for a version that is known, has three numbers, and is later than the last one that is too old. */
export function isNewEnough(version) {
  if (!/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(version ?? '')) return false;
  const [mine, last] = [numbers(version), numbers(LAST_TOO_OLD)];
  const first = mine.findIndex((n, i) => n !== last[i]);
  return first !== -1 && mine[first] > last[first];
}
