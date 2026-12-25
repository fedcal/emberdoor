// Was this module started as a program? Both paths are resolved on the disk, so a link to the
// script, a linked folder or other capital letters cannot turn a check into silence and exit 0.
// The same file is copied wherever it is needed: plugins are installed apart from each other.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const real = (p) => {
  try { return fs.realpathSync.native(p); } catch { return path.resolve(p); }
};

export const startedDirectly = (moduleUrl, argv1 = process.argv[1]) => Boolean(argv1) && real(argv1) === real(fileURLToPath(moduleUrl));
