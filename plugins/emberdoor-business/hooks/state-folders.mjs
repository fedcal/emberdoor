/**
 * Where a project keeps its state, under every name the product has had (names.mjs, STATE_DIRS).
 *
 * A project level normally holds one state folder, under the name the product had when it was
 * created, and works under that name for as long as it exists: nothing here creates a second one.
 * When a level holds more than one, each of them governs it: for a setting the strictest value
 * wins, and an override or an approval counts only when every folder has it. No folder can be
 * trusted less or more than another, because a planted one looks the same as a colleague's.
 *
 * This file is VENDORED, beside names.mjs, in every plugin that opens the folder without the
 * kernel (`test/state-folders.test.mjs` lists the copies and fails when one differs).
 * Node standard library only; the only other module it imports is names.mjs.
 */
import fs from 'node:fs';
import path from 'node:path';
import { STATE_DIRS } from './names.mjs';

/**
 * The folder `init` creates in a project that has none. It may be the newest name only in a release
 * whose shell-write rules (switchboard-write.mjs) protect every folder of STATE_DIRS.
 */
export const NEW_STATE_DIR = STATE_DIRS.at(-1);

/** The state folders `root` holds, oldest name first. A link counts when its target exists. */
export function stateBases(root) {
  return STATE_DIRS.map((name) => path.join(root, name)).filter((base) => fs.existsSync(base));
}

/** True when `root` holds a state folder under any name. */
export function hasState(root) {
  return stateBases(root).length > 0;
}

/**
 * The folder that holds this project's memory, runbooks, metrics and session files. With more than
 * one: the newest that has a config.json, else the oldest, so that a folder somebody created by
 * accident, without a configuration, never takes over. With none: the one `init` would create.
 */
export function stateBase(root) {
  const bases = stateBases(root);
  const configured = bases.filter((base) => fs.existsSync(path.join(base, 'config.json')));
  return configured.at(-1) ?? bases[0] ?? path.join(root, NEW_STATE_DIR);
}

/** The name of that folder, to show to a person. */
export function stateName(root) {
  return path.basename(stateBase(root));
}

/** One file of the project state in every folder `root` holds, the folder of stateBase() first. */
export function stateFiles(root, ...parts) {
  const main = stateBase(root);
  return [main, ...stateBases(root).filter((base) => base !== main)].map((base) => path.join(base, ...parts));
}
