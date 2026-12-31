// Which files of the project a run changed. The engine's own cache (.godot) is left out.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { projectFiles } from './folder.mjs';

/** The bytes of a file that holds nothing: NUL, tab, line feed, carriage return, space. */
const BLANK = new Set([0, 9, 10, 13, 32]);
const SKIP = new Set(['.godot', '.git', 'node_modules']);

/** A file of the project by its bytes. One outside it, behind a link, is nobody's to read here: its size and time. */
function stamp({ full, outside }) {
  if (outside) { const { size, mtimeMs } = fs.statSync(full); return { hash: `${size} ${mtimeMs}`, blank: size === 0 }; }
  const content = fs.readFileSync(full);
  return { hash: createHash('sha256').update(content).digest('hex'), blank: content.every((b) => BLANK.has(b)) };
}

export const snapshot = (root) => new Map(projectFiles(root, { skip: (name) => SKIP.has(name) }).map((f) => [path.relative(root, f.full).split(path.sep).join('/'), stamp(f)]));

export function changes(before, after) {
  const differ = [...before].filter(([f, was]) => after.has(f) && after.get(f).hash !== was.hash);
  const emptied = differ.filter(([f, was]) => !was.blank && after.get(f).blank).map(([f]) => f);
  const changed = differ.map(([f]) => f).filter((f) => !emptied.includes(f));
  const created = [...after.keys()].filter((f) => !before.has(f));
  const removed = [...before.keys()].filter((f) => !after.has(f));
  return { changed, created, removed, emptied };
}
