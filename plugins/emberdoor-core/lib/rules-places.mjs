/**
 * Where the rules a project or a person wrote are kept (ROADMAP M98), apart from lib/user-rules.mjs, which reads them:
 * a gate asks at every call whether there is one, and loads the reader only then. Node standard library only.
 */
import fs from 'node:fs';
import { globalRulesFile } from './config-layers.mjs';
import { stateFiles } from './state-folders.mjs';

export const RULES_FILE = 'rules.json';

/**
 * Every rules file that holds under the governing directories `chain` for a project at `root`:
 * `{ file, home, own }`. `home` is the folder its globs start from. The rules a person installed for
 * all their projects (`own`) are read last and start from the project too.
 */
export const rulesFiles = (chain, root = chain[0]) => [
  ...chain.flatMap((dir) => stateFiles(dir, RULES_FILE).map((file) => ({ file, home: dir, own: false }))),
  { file: globalRulesFile(), home: root, own: true },
];

/** Is there anything at one of those places, also a link or a file that cannot be read? Only "no such file" is a no. */
export const hasRulesFile = (chain) => rulesFiles(chain).some(({ file }) => {
  try { fs.lstatSync(file); return true; } catch (err) { return err.code !== 'ENOENT' && err.code !== 'ENOTDIR'; }
});
