/**
 * What the way the app was started means for it, decided here and only here. A finished app takes nothing from its
 * surroundings: `refused` is the switch it does not accept, `alone` is that a second copy leaves, and `data` is the
 * folder that the tests use, which only an app that is not finished can be told.
 */
import { refusedSwitch } from './hardening.mjs';

export function startOf({ argv, env, platform, packaged }) {
  const checking = argv.includes('--self-check');
  return Object.freeze({
    checking,
    refused: packaged ? refusedSwitch(argv, platform) : null,
    alone: packaged && !checking,
    data: packaged ? null : env.FOUNDRY_DESKTOP_DATA || null,
  });
}
