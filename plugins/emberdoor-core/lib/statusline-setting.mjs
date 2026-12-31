/**
 * `emberdoor profile --statusline` (ROADMAP M66, REQ-ECCP-026): adds the Emberdoor status line to the settings of
 * one project. It prints the change before it makes it, changes that key and no other, and never takes the
 * place of a status line that somebody chose: the settings of a project win over those of the person.
 */
import fs from 'node:fs';
import path from 'node:path';

import { settingsFiles } from './renamed-rules.mjs';
import { checkWritable, safeWrite } from './safe-write.mjs';

export const STATUS_LINE = Object.freeze({ type: 'command', command: 'emberdoor statusline', refreshInterval: 10 });
const KEY = 'statusLine';

/** The object in a settings file, `{}` when there is no file, null when it holds something else. */
function settingsIn(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) { return e.code === 'ENOENT' ? {} : null; }
  try {
    const found = JSON.parse(text);
    return found !== null && typeof found === 'object' && !Array.isArray(found) ? found : null;
  } catch { return null; }
}

const isOurs = (line) => line?.type === STATUS_LINE.type && line?.command === STATUS_LINE.command;
const added = () => JSON.stringify({ [KEY]: STATUS_LINE }, null, 2).split('\n').slice(1, -1).map((line) => `+ ${line}`);

/** Returns the exit code: 0 written or already there, 1 not written, and why. */
export function addStatusLine(root, { out = console.log, err = console.error, files = settingsFiles({ cwd: root }) } = {}) {
  const file = path.join(root, '.claude', 'settings.json');
  const shown = path.relative(root, file);
  const all = [...new Set([file, ...files])].map((name) => ({ name, settings: settingsIn(name) }));
  const broken = all.find(({ settings }) => settings === null);
  if (broken) { err(`Nothing was written: ${broken.name} could not be read as a JSON object, so it is not known whether you already have a status line.`); return 1; }
  const theirs = all.find(({ settings }) => settings[KEY] !== undefined && !isOurs(settings[KEY]));
  if (theirs) {
    err(`Nothing was written: you already have a status line, in ${theirs.name}. To use this one instead, replace that key yourself:`);
    err(JSON.stringify({ [KEY]: STATUS_LINE }, null, 2));
    return 1;
  }
  const [{ settings: current }] = all;
  if (isOurs(current[KEY])) { out(`The status line of Emberdoor is already in ${shown}.`); return 0; }
  checkWritable(root, file);
  for (const line of [`Change to ${shown}, and to nothing else:`, ...added()]) out(line);
  safeWrite(root, file, `${JSON.stringify({ ...current, [KEY]: STATUS_LINE }, null, 2)}\n`);
  out(`Written. Restart Claude Code to see the line. If it stays empty, the command "emberdoor" is not on the PATH of Claude Code. To take it away, delete the key "${KEY}".`);
  return 0;
}
