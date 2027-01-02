/**
 * The folder that `~` and `$HOME` name in a command, for every reader of shell words: bash takes it from HOME, also on
 * Windows, where os.homedir() reads USERPROFILE; PowerShell goes where os.homedir() says. Node standard library only.
 */
import os from 'node:os';

/** @returns {string|null} with `/` between its parts; null when the system does not tell it. */
export function homeFolder(dialect = 'bash') {
  try { return ((dialect !== 'powershell' && process.env.HOME) || os.homedir()).replaceAll('\\', '/') || null; } catch { return null; }
}
