/**
 * The plugin's own settings in config.json, as the project's state folders give them. Node standard library only.
 *
 *   settingIn(root, kernel, key) -> the value of `delivery.<key>`, or null
 *
 * With more than one state folder, two that say different things say nothing. A file that cannot be parsed says nothing
 * either, and takes the word away from the others: nobody knows what it would have said.
 */
import { stateFiles } from './state-folders.mjs';

const UNREADABLE = Symbol('unreadable');

function said(root, file, kernel, key) {
  const text = kernel.readInside(root, file);
  if (text === null) return undefined;
  try { return JSON.parse(text)?.delivery?.[key]; } catch { return UNREADABLE; }
}

export function settingIn(root, kernel, key) {
  const votes = [...new Set(stateFiles(root, 'config.json').map((file) => said(root, file, kernel, key)).filter((v) => v !== undefined))];
  return votes.length === 1 && votes[0] !== UNREADABLE ? votes[0] : null;
}
