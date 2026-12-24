/**
 * Whether the files that the delivery file names are in this folder. It only looks: nothing is read,
 * started or created. Node standard library only.
 *
 *   isFolder(root, relative), isFile(root, relative) -> boolean
 *   programOf(command) -> the project's own program that a command starts, or null
 *
 * A command is a list of words, and only a guess says which of them is a file. So it looks for two
 * things: the program itself when it is written with a folder, and otherwise the first word that ends
 * like a script. A program of the machine, an installed tool, the output of a build and a word with a
 * variable in it are not looked for: their absence here would mean nothing.
 */
import fs from 'node:fs';
import path from 'node:path';

const SCRIPT = /\.(?:[cm]?[jt]s|sh|bash|ps1|py|rb|pl|php|bat|cmd)$/i;
const MADE_LATER = new Set(['node_modules', 'vendor', 'venv', '.venv', 'target', 'build', 'dist']);
const segments = (p) => p.split(/[\\/]/).filter((s) => s && s !== '.');

/** Whether a word is a path inside the project, written out in full. */
function ofTheProject(word) {
  if (/^[\\/~]|^[A-Za-z]:|[${}%*]/.test(word)) return false;
  const parts = segments(word);
  return parts.length > 0 && !parts.includes('..') && !parts.some((s) => MADE_LATER.has(s));
}

export function programOf(command) {
  const [program, ...rest] = command;
  const word = /[\\/]/.test(program) ? program : rest.find((w) => !w.startsWith('-') && SCRIPT.test(w));
  return word && ofTheProject(word) ? segments(word).join('/') : null;
}

const statOf = (root, relative) => {
  try { return fs.statSync(path.join(root, ...segments(relative))); } catch { return null; }
};
export const isFolder = (root, relative) => statOf(root, relative)?.isDirectory() ?? false;
export const isFile = (root, relative) => statOf(root, relative)?.isFile() ?? false;
