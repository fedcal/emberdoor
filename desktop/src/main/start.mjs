/**
 * What the way the app was started means for it, decided here and only here. A finished app takes nothing from its
 * surroundings: `refused` is the argument it does not accept, `alone` is that a second copy leaves, and `data` is the
 * folder that the tests use, which only an app that is not finished can be told.
 */
import { refusedArgument, SELF_CHECK } from './hardening.mjs';

export function startOf({ argv, env, platform, packaged }) {
  const checking = argv.includes(SELF_CHECK);
  return Object.freeze({
    checking,
    refused: packaged ? refusedArgument(argv, platform) : null,
    alone: packaged && !checking,
    data: packaged ? null : env.FOUNDRY_DESKTOP_DATA || null,
  });
}
