/**
 * One state folder per project.
 *
 * Skills, agents and messages name the state folder this release creates. A project started under
 * an earlier product name keeps its own folder, so an agent that follows an instruction to the
 * letter would create a second one beside it: files nobody finds again, and one more configuration
 * that votes. The two write gates refuse that and name the folder to use; a session and a subagent
 * are told once, when they start.
 *
 * Not a security rule: a second folder can only tighten a project (state-folders.mjs). Once both
 * exist these functions say nothing and the other rules decide.
 * Node standard library only.
 */
import { step, stepDisk } from './judge-budget.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { foldName } from './fold-name.mjs';
import { STATE_DIRS } from './names.mjs';
import { currentProduct } from './plugins.mjs';
import { hasState, stateName } from './state-folders.mjs';
import { FOLD_CASE } from './write-rules.mjs';

/**
 * The folder a write to the absolute path `target` would create beside the one its level already
 * has: `{ own, other }`, or null when the write creates none.
 */
export function secondFolder(target) {
  for (let at = path.resolve(target); path.dirname(at) !== at; at = path.dirname(at)) {
    step(at.length);
    const other = path.basename(at);
    // Where the disk ignores letter case, `.X` and `.x` are one folder (write-rules.mjs).
    const named = FOLD_CASE ? foldName(other) : other;
    const level = path.dirname(at);
    if (!STATE_DIRS.includes(named)) continue;
    stepDisk();
    if (!fs.existsSync(at) && hasState(level)) return { own: stateName(level), other };
  }
  return null;
}

/** What the person or the agent reads when a write is refused for that. */
export const secondFolderReason = ({ own, other }) =>
  `This project keeps its state in \`${own}/\`, and this write would create a second folder, \`${other}/\`, beside it. `
  + `Use the same path under \`${own}/\` instead. The two names stand for the same folder: \`${own}/\` is the one this project was started with.`;

/** One line for a session or a subagent, when this project's folder is not the one the instructions name. */
export function folderNote(root) {
  const shipped = `.${currentProduct()}`;
  if (!hasState(root) || stateName(root) === shipped) return null;
  const own = stateName(root);
  return `This project keeps its state in \`${own}/\`. Where an instruction names \`${shipped}/\`, read and write the same path under \`${own}/\`.`;
}
