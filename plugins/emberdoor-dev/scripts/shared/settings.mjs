/**
 * Finding the settings a tool would read, before it is started. Node standard library only.
 *
 *   upwards(dir)                  dir and the folders above it, up to the top of its repository.
 *   filesNamed(dir, wanted, skip) { files, problems }: paths of the files under dir that wanted(name) picks.
 *
 * git's list of files is not used here: a file that git ignores is read by the tool all the same. A link to a file
 * counts, a link to a folder is not followed. What cannot be read is a problem and not a silence.
 */

import fs from 'node:fs';
import path from 'node:path';

const MAX_ENTRIES = 200_000;
const MAX_DEPTH = 40;

export { upwards } from '../node-typescript/project.mjs';

const isFile = (file) => { try { return fs.statSync(file).isFile(); } catch { return false; } };

export function filesNamed(dir, wanted, skip = () => false) {
  const files = [];
  const problems = [];
  let seen = 0;
  const queue = [[dir, 0]];
  while (queue.length) {
    const [folder, depth] = queue.pop();
    const shown = path.relative(dir, folder).split(path.sep).join('/') || '.';
    let entries;
    try { entries = fs.readdirSync(folder, { withFileTypes: true }); } catch (e) { problems.push(`${shown} cannot be read (${e.code})`); continue; }
    seen += entries.length;
    if (seen > MAX_ENTRIES) { problems.push(`more than ${MAX_ENTRIES} files: not all were looked at`); break; }
    for (const entry of entries) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === '.git' || skip(entry.name)) continue;
        if (depth === MAX_DEPTH) problems.push(`${shown}/${entry.name} is deeper than ${MAX_DEPTH} folders`);
        else queue.push([full, depth + 1]);
      } else if (wanted(entry.name) && (entry.isFile() || (entry.isSymbolicLink() && isFile(full)))) files.push(full);
    }
  }
  return { files: files.sort(), problems };
}
