/**
 * A hard link is a second name for the same file: `echo x > notes.json` changes the settings when `notes.json`
 * is one of them. Nothing in the path says so; the device and the file number do.
 *
 * Looked for only when the file written has more than one name, in every state folder from `from` and from the
 * file itself up to the root. Node standard library only.
 */
import { stepDisk } from './judge-budget.mjs';
import fs from 'node:fs';
import path from 'node:path';

import { STATE_DIRS } from './names.mjs';

/** The files that switch the gates on and off, and the one that holds what a person decided. */
export const SETTINGS_FILES = Object.freeze(['config.json', 'overrides.json', 'approvals.json', 'decisions.jsonl']);

const lookAt = (file) => { stepDisk(); try { return fs.statSync(file, { bigint: true }); } catch { return null; } };

function* above(dir) {
  for (let cur = path.resolve(dir); ; cur = path.dirname(cur)) {
    yield cur;
    if (path.dirname(cur) === cur) return;
  }
}

/** Is `abs` another name of a settings file? */
export function hardLinkedSettings(abs, from = '') {
  const file = lookAt(abs);
  if (!file?.isFile() || file.nlink < 2n) return false;
  const folders = new Set([...above(path.dirname(abs)), ...(from ? above(from) : [])]);
  return [...folders].some((dir) => STATE_DIRS.some((state) => SETTINGS_FILES.some((name) => {
    const other = lookAt(path.join(dir, state, name));
    return other !== null && other.ino === file.ino && other.dev === file.dev;
  })));
}
