/**
 * Is the plugin still there and switched on? A server that outlives its plugin would be a process nobody
 * asked for, so the office looks every two seconds. It reads Claude Code's settings and never writes them.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const NAME = 'emberdoor-office@';
const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };

/** The last settings file that names the plugin decides, as in Claude Code: the user's, the project's, the project's local one. */
export function switchedOff({ project = null, home = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude') } = {}) {
  const files = [path.join(home, 'settings.json'), ...(project ? ['settings.json', 'settings.local.json'].map((f) => path.join(project, '.claude', f)) : [])];
  const said = files.flatMap((file) => Object.entries(readJson(file)?.enabledPlugins ?? {})).filter(([key]) => key.startsWith(NAME)).map(([, on]) => on);
  return said.at(-1) === false;
}

/** With a page open but nothing recorded for this long, the page was forgotten. */
export const SILENT_MS = 3_600_000;
const writtenAt = (data) => { try { return fs.statSync(path.join(data, 'events.jsonl')).mtimeMs; } catch { return 0; } };
export function silent({ data, now = Date.now }) {
  const since = now();
  return () => (now() - Math.max(since, writtenAt(data)) >= SILENT_MS ? 'nothing was recorded for an hour' : null);
}

/** A question for the server to ask now and then: why it should end, or null. */
export function gone({ data, project, home }) {
  const own = fileURLToPath(import.meta.url);
  const hadFolder = fs.existsSync(data);
  return () => {
    if (!fs.existsSync(own)) return 'the plugin was removed';
    if (hadFolder && !fs.existsSync(data)) return 'its data folder was deleted';
    return switchedOff({ project, home }) ? 'the plugin was switched off' : null;
  };
}
