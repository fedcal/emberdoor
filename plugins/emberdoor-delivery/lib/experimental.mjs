/**
 * The switch of the delivery cycle (ROADMAP.md, D-next of 2026-12-31): the cycle may be released before its trial on real
 * platforms, and then only as an experiment that a person turns on. Node standard library only.
 *
 *   isOn(root, kernel)   whether config.json says `"delivery": { "experimental": true }`
 *
 * With more than one state folder, one that says otherwise keeps it off. A file that cannot be read is no yes.
 * The switch opens the commands and nothing else: no rule of a promotion looks at it.
 */
import { settingIn } from './settings.mjs';

export const EXPERIMENTAL = 'Experimental: never tried on real platforms.';
export const OFF = 'the delivery cycle is off. It is experimental and was never tried on real platforms: read https://emberdoor.federicocalo.dev/en/plugins/delivery/, and to turn it on add "delivery": { "experimental": true } to config.json in the state folder of this project';

export const isOn = (root, kernel) => settingIn(root, kernel, 'experimental') === true;
