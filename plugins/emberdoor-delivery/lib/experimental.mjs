/**
 * The switch of the delivery cycle (ROADMAP.md, D-next of 2026-12-31): the cycle may be released before its trial on real
 * platforms, and then only as an experiment that a person turns on. Node standard library only.
 *
 *   offReason({ root, kernel, env })   the sentence for when it is not
 *   isOn(root, kernel)   whether config.json says `"delivery": { "experimental": true }`
 *
 * With more than one state folder, one that says otherwise keeps it off. A file that cannot be read is no yes.
 * The switch opens the commands and nothing else: no rule of a promotion looks at it.
 */
import { personalKeys } from './personal-layers.mjs';
import { settingIn } from './settings.mjs';

export const EXPERIMENTAL = 'Experimental: never tried on real platforms.';
export const OFF = 'the delivery cycle is off. It is experimental and was never tried on real platforms: read https://emberdoor.federicocalo.dev/en/plugins/delivery/, and to turn it on add "delivery": { "experimental": true } to config.json in the state folder of this project';

/** Why it is off, for a person who turned it on in a file that does not count. */
export function offReason(ctx) {
  const personal = personalKeys(ctx).find((x) => x.keys?.includes('delivery.experimental'));
  return personal ? `${OFF}. Your ${personal.layer} configuration sets delivery.experimental, and that is ignored: only the file that the project shares counts` : OFF;
}

export const isOn = (root, kernel) => settingIn(root, kernel, 'experimental') === true;
