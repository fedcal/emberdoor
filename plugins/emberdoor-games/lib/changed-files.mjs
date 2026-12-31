// Names every file a run changed: in the answer up to SHOWN, and above that in a list outside the project.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const SHOWN = 10;

/** One line for each file. A name with a control character in it is written as JSON, so that it stays one line. */
const line = (word, file) => `${word}\t${/\p{Cc}/u.test(file) ? JSON.stringify(file) : file}\n`;

/**
 * Returns `say(word, names)`: the names, or the count and the path of the list. `groups` is [[word, names]], and the list,
 * written once and only when a group is longer than SHOWN, holds them all. If it cannot be written, the answer names them.
 */
export function namesOf(groups) {
  let list = null;
  if (groups.some(([, names]) => names.length > SHOWN)) {
    try {
      list = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-games-list-')), 'changed-files.txt');
      fs.writeFileSync(list, groups.flatMap(([word, names]) => names.map((f) => line(word, f))).join(''), { flag: 'wx', mode: 0o600 });
    } catch { list = null; }
  }
  return (names) => (list && names.length > SHOWN
    ? `${names.length} files, more than the ${SHOWN} that are shown here. All of them: ${list}` : names.join(', '));
}
