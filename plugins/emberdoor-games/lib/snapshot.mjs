// Which files of the project a run changed. The engine's own cache (.godot) is left out.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { entriesOf } from './folder.mjs';

/** The bytes of a file that holds nothing: NUL, tab, line feed, carriage return, space. */
const BLANK = new Set([0, 9, 10, 13, 32]);
const SKIP = new Set(['.godot', '.git', 'node_modules']);

export function snapshot(root) {
  const found = new Map();
  const walk = (dir, above, follow = true) => {
    for (const { name, full, ...e } of entriesOf(dir, above, follow)) {
      if (SKIP.has(name)) continue;
      if (e.isDirectory) walk(full, e.above, follow && !name.startsWith('.'));
      else if (e.isFile) {
        const content = fs.readFileSync(full);
        found.set(path.relative(root, full).split(path.sep).join('/'), { hash: createHash('sha256').update(content).digest('hex'), blank: content.every((b) => BLANK.has(b)) });
      }
    }
  };
  walk(root);
  return found;
}

export function changes(before, after) {
  const differ = [...before].filter(([f, was]) => after.has(f) && after.get(f).hash !== was.hash);
  const emptied = differ.filter(([f, was]) => !was.blank && after.get(f).blank).map(([f]) => f);
  const changed = differ.map(([f]) => f).filter((f) => !emptied.includes(f));
  const created = [...after.keys()].filter((f) => !before.has(f));
  const removed = [...before.keys()].filter((f) => !after.has(f));
  return { changed, created, removed, emptied };
}
