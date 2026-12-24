// Which files of the project a run changed. The engine's own cache (.godot) is left out.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const SKIP = new Set(['.godot', '.git', 'node_modules']);

export function snapshot(root) {
  const found = new Map();
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (SKIP.has(e.name)) continue;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.isFile()) found.set(path.relative(root, full).split(path.sep).join('/'), createHash('sha256').update(fs.readFileSync(full)).digest('hex'));
    }
  };
  walk(root);
  return found;
}

export function changes(before, after) {
  const changed = [...before].filter(([f, h]) => after.has(f) && after.get(f) !== h).map(([f]) => f);
  const created = [...after.keys()].filter((f) => !before.has(f));
  const removed = [...before.keys()].filter((f) => !after.has(f));
  return { changed, created, removed };
}
