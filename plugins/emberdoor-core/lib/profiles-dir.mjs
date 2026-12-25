/**
 * Where profiles and the scale matrix (profiles/scales.json) are read from. Node standard library only.
 *
 * THE RULE, one for the CLI and for every hook (issue #161):
 *
 *   In an INITIALISED project (a `.emberdoor/` governs it) the profiles directory is the one shipped
 *   with this installation, and nothing else. EMBERDOOR_PROFILES_DIR and the project's own
 *   `./profiles/` are ignored: no caller chooses what a profile or a scale is.
 *
 *   Outside an initialised project EMBERDOOR_PROFILES_DIR pins the directory outright; without it
 *   the shipped directory is tried, then `./profiles/` of the project.
 *
 * Why: the scale matrix decides whether a Tier 2 call needs a distinct approver, and a profile
 * decides which gates a project starts with. An environment variable is a caller's choice:
 * whoever, or whatever, sets the environment a session starts in chooses it, and a hook inherits
 * that environment. `emberdoor profile` already refused it in an initialised project (re-review of
 * e42bd85, F1b; of f674d17, F1c) while hooks/connector-gate.mjs and the SessionStart hook honoured
 * it unconditionally, so a scales.json named through the variable could drop the two-person rule
 * at the gate. Both hooks only ever run in an initialised project, so for them this is "shipped
 * only".
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { envNames, envValue } from './names.mjs';

const CORE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Under every name the product has had (names.mjs), with the same rule for each.
export const [PROFILES_ENV] = envNames('PROFILES_DIR');
const profilesEnv = (env) => envValue(env, 'PROFILES_DIR');

/**
 * The plugin's own `profiles/`, and nothing outside the plugin: Claude Code installs the plugin's
 * folder alone, so a path above it means something else in every layout (issue #382).
 */
export function shippedProfilesDirs(coreRoot = CORE_ROOT) {
  return [path.join(coreRoot, 'profiles')];
}

/**
 * The directories to try, in order, under the rule above. `initialised` is the caller's answer to
 * "does a .emberdoor/ govern this project": a gate that reached its decision always passes true.
 */
export function profilesDirs({ initialised, projectRoot = null, env = process.env, coreRoot = CORE_ROOT }) {
  const shipped = shippedProfilesDirs(coreRoot);
  if (initialised) return shipped;
  if (profilesEnv(env)) return [path.resolve(profilesEnv(env))];
  return projectRoot ? [...shipped, path.join(projectRoot, 'profiles')] : shipped;
}

/** True when the variable is set and the rule ignores it: the CLI says so on stderr. */
export function profilesOverrideIgnored({ initialised, env = process.env }) {
  return Boolean(initialised && profilesEnv(env));
}
