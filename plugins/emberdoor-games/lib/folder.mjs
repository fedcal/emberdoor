// The files of a project folder as Godot sees them: it asks the system what a link leads to, so a linked addon is part of
// the project (get_next in drivers/unix/dir_access_unix.cpp, 4.8). Every real folder is read once, under its own name
// when it has one in the project and else under that of the first link: folders that link to each other come to an end.
import fs from 'node:fs';
import path from 'node:path';

/** A link can lead to a whole disk. Above this nothing is measured. */
export const MOST_FOLDERS = 20_000;

/** What a link leads to; null for a dead one. */
const target = (full) => { try { return fs.statSync(full); } catch { return null; } };
const hidden = (name) => name.startsWith('.');

/**
 * `[{ name, full, outside }]`, `outside` for a file whose real place is not in the project. `skip(name)` leaves an entry out,
 * `closed(names)` a folder by what it holds. A link with a hidden name, or below a hidden folder, is not followed: Godot
 * does not read those, and it could lead anywhere. Throws above `most` folders.
 */
export function projectFiles(root, { skip = () => false, closed = () => false, most = MOST_FOLDERS } = {}) {
  const top = fs.realpathSync(root);
  const inside = (real) => real === top || real.startsWith(top + path.sep);
  const seen = new Set();
  const files = [];
  const links = [];
  const read = (dir, follow) => {
    const here = fs.realpathSync(dir);
    if (seen.has(here)) return;
    if (seen.size >= most) throw new Error(`the project, with what its links lead to, has more than ${most} folders`);
    seen.add(here);
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    if (here !== top && closed(entries.map((e) => e.name))) return;
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (skip(e.name)) continue;
      if (e.isDirectory()) read(full, follow && !hidden(e.name));
      else if (e.isFile()) files.push({ name: e.name, full, outside: !inside(here) });
      else if (e.isSymbolicLink() && follow && !hidden(e.name)) {
        const kind = target(full);
        if (kind?.isDirectory()) links.push(full);
        else if (kind?.isFile()) files.push({ name: e.name, full, outside: !inside(fs.realpathSync(full)) });
      }
    }
  };
  read(root, true);
  // The list grows while it is read: a linked folder can hold more links.
  for (const link of links) read(link, true);
  return files;
}
