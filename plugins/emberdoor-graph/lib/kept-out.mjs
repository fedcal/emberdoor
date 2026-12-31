/** The ignore file of `<state folder>/sources/` (lib/sources.mjs), and the same rule where there is no git to apply it. */
import fs from 'node:fs';
import path from 'node:path';
import { STATE_DIRS } from './names.mjs';

export const LIST = 'sources.json';
export const IGNORE_FILE = '.gitignore';
export const IGNORE_TEXT = `# Written by emberdoor-graph: documents from outside stay out of git.\n*\n!${IGNORE_FILE}\n!${LIST}\n`;

/** `(rel) => boolean`: is this file of the tree one that the ignore file hides? For a tree without git. */
export function keptOut(root) {
  const hides = STATE_DIRS.filter((d) => { try { return fs.readFileSync(path.join(root, d, 'sources', IGNORE_FILE), 'utf8') === IGNORE_TEXT; } catch { return false; } });
  return (rel) => hides.some((d) => rel.startsWith(`${d}/sources/`) && ![IGNORE_FILE, LIST].includes(rel.slice(d.length + '/sources/'.length)));
}
