/**
 * Whether a plugin is on, from what `claude plugin list --json` says of its installations. There is only this reading:
 * Home, the checks and the page of the plugins all use it, so they cannot disagree.
 *
 * `enabled` is the answer of Claude Code after all the settings are put together. `projectEnabled` only says what the
 * file of the project asks for, which a setting of the person can overrule, so it is not looked at. `isHere(folder)` is
 * whether an installation for that folder is one for the folder that was asked about.
 */
export const isElsewhere = ({ projectPath }, isHere) => typeof projectPath === 'string' && projectPath !== '' && !isHere(projectPath);
const isFor = ({ projectPath }, isHere) => typeof projectPath === 'string' && projectPath !== '' && isHere(projectPath);

/**
 * Of the installations of a plugin the one that counts: made for this folder, then one that is not made for another folder
 * (one that is on first), then the rest. Claude Code can say "on" for an installation of another folder too.
 */
export function chooseInstall(installs, isHere) {
  const near = installs.filter((one) => !isElsewhere(one, isHere));
  const on = ({ enabled }) => enabled === true;
  return installs.find((one) => isFor(one, isHere)) ?? near.find(on) ?? near[0] ?? installs.find(on) ?? installs[0] ?? null;
}

/** 'on', 'off', 'elsewhere' (off, and installed only for another folder), or 'unknown' when Claude Code gives no yes or no. */
export function stateOf(install, isHere) {
  if (typeof install.enabled !== 'boolean') return 'unknown';
  if (install.enabled) return 'on';
  return isElsewhere(install, isHere) ? 'elsewhere' : 'off';
}

/** The same for who only asks whether it is on here: true, false, or null for "not known". */
export function isOnHere(install, isHere) {
  const state = stateOf(install, isHere);
  return state === 'unknown' ? null : state === 'on';
}
