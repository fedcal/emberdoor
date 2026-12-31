// The entries of a project folder as Godot sees them: it asks the system what a link leads to, so a linked addon is part of
// the project (get_next in drivers/unix/dir_access_unix.cpp, 4.8). A link that leads back to a folder being read is left out.
import fs from 'node:fs';
import path from 'node:path';

/** What a link leads to; null for a dead one. */
const target = (full) => { try { return fs.statSync(full); } catch { return null; } };

/**
 * `[{ name, full, isDirectory, isFile, above }]`. `above` holds the real paths of the folders on the way: pass it on when
 * reading a folder found here. A link with a hidden name is not followed, and none is when `follow` is false: below a hidden
 * folder, which Godot does not read, a link could lead anywhere.
 */
export function entriesOf(dir, above = [fs.realpathSync(dir)], follow = true) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    const link = e.isSymbolicLink();
    if (link && (!follow || e.name.startsWith('.'))) return [];
    const kind = link ? target(full) : e;
    if (!kind) return [];
    if (!kind.isDirectory()) return [{ name: e.name, full, isDirectory: false, isFile: kind.isFile(), above }];
    const real = fs.realpathSync(full);
    return link && above.includes(real) ? [] : [{ name: e.name, full, isDirectory: true, isFile: false, above: [...above, real] }];
  });
}
