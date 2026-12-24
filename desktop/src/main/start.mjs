/**
 * What the way the app was started means for it, decided here and only here. A finished app takes nothing from its
 * surroundings: `refused` is the argument it does not accept, `alone` is that a second copy leaves, and `data` is the
 * folder that the tests use, which only an app that is not finished can be told.
 */
import { plain } from '../core/plain.mjs';
import { defaultPreferences } from '../core/preferences.mjs';
import { translator } from '../locales/index.mjs';
import { refusedArgument, SELF_CHECK } from './hardening.mjs';

export function startOf({ argv, env, platform, packaged }) {
  const checking = argv.includes(SELF_CHECK);
  return Object.freeze({
    checking,
    refused: packaged ? refusedArgument(argv, platform) : null,
    alone: packaged && !checking,
    data: packaged ? null : env.EMBERDOOR_DESKTOP_DATA || null,
  });
}

/**
 * Tells the person why the app does not open: they may have dropped a folder on its icon. `box` is one of the system; on
 * Linux, where there is none this early, it writes to the terminal. A check of the package has nobody to press its button.
 */
export function tellRefused({ checking, refused }, { languages, box }) {
  if (checking) return;
  const t = translator(defaultPreferences(languages[0] ?? '').language);
  box(t('start.refused'), t('start.refused.explain', { argument: plain(refused) }));
}
