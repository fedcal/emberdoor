/**
 * What the kernel's command line asks of the office (docs/adr/0009): `emberdoor notify`, the number of agents
 * that asked the person, for the status line, and whether this system can show a notification for `emberdoor doctor`.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AFTER_SECONDS, askedNow, openQuestions, readHours } from './attention.mjs';
import { diskReader } from './disk.mjs';
import { notifierOf, tell, watchRecord } from './notify.mjs';
import { apply, emptyOffice, view } from './office.mjs';
import { readSettings } from './project.mjs';
import { readFiles } from './record.mjs';
import { gone } from './still-on.mjs';

export { notifierOf };
const USE = 'Use: emberdoor notify [--check] [--data <folder>]';
const changedAt = (file) => { try { return fs.statSync(file).mtimeMs; } catch { return 0; } };

/** The plugin's data folder: the one Claude Code gives to a hook, else the one written last. Null when there is none. */
export function dataFolderOf(env = process.env, home = os.homedir()) {
  if (env.CLAUDE_PLUGIN_DATA && /emberdoor-office/.test(path.basename(env.CLAUDE_PLUGIN_DATA))) return env.CLAUDE_PLUGIN_DATA;
  const all = path.join(env.CLAUDE_CODE_PLUGIN_CACHE_DIR || path.join(env.CLAUDE_CONFIG_DIR || path.join(home, '.claude'), 'plugins'), 'data');
  let names = [];
  try { names = fs.readdirSync(all).filter((n) => /^emberdoor-office(?:-|$)/.test(n)); } catch { /* nothing was ever recorded */ }
  return names.map((n) => path.join(all, n)).sort((a, b) => changedAt(path.join(b, 'events.jsonl')) - changedAt(path.join(a, 'events.jsonl')))[0] ?? null;
}

/** How many agents asked the person and were not heard of since, or null when there is no record to read. */
export function askedCount({ data = dataFolderOf(), now = Date.now() } = {}) {
  if (!data) return null;
  const text = readFiles(data).map((f) => f.text).join('\n');
  return text.trim() === '' ? null : askedNow(view(openQuestions(text, now).reduce(apply, emptyOffice()), now).sessions, now);
}

/** The settings of the project as the notifier uses them. */
export async function noticeSettings(root) {
  const { notify, notifyAfterSeconds, quietHours } = await readSettings(diskReader, root);
  return { on: notify === true, afterMs: (notifyAfterSeconds ?? AFTER_SECONDS) * 1000, hours: readHours(quietHours), wrongHours: quietHours !== null && readHours(quietHours) === null };
}

export async function run(args, { root }) {
  const given = args.indexOf('--data');
  const data = given >= 0 ? args[given + 1] : dataFolderOf();
  const rest = args.filter((_, i) => given < 0 || (i !== given && i !== given + 1));
  if (rest.some((a) => a !== '--check') || (given >= 0 && !data)) { console.error(USE); return 2; }
  const notifier = notifierOf();
  if (rest.includes('--check')) {
    console.log(notifier ? `Notifications: through ${notifier.program}. Whether the system shows them is a setting of the system, and was not measured.` : 'Notifications: this system has no notifier that can be used. The bell of the terminal is used instead.');
    return notifier ? 0 : 1;
  }
  if (!data) { console.error('could-not-measure: nothing is recorded yet. The record begins with the first session after emberdoor-office is enabled.'); return 2; }
  const { afterMs, hours, wrongHours } = await noticeSettings(root);
  if (wrongHours) { console.error('office.quietHours is not written as "22:00-07:00".'); return 2; }
  console.log(`Telling when an agent asked you more than ${afterMs / 1000} s ago with no news since, when a long turn ends and when a token budget was passed, ${notifier ? `through ${notifier.program}` : 'with the bell of the terminal'}. Ctrl+C ends it.`);
  const stop = watchRecord({ data, project: root, afterMs, hours, say: (text) => tell(text, { notifier }) });
  const ended = gone({ data, project: root });
  return new Promise((resolve) => {
    const finish = (why) => { clearInterval(timer); stop(); console.log(`No longer telling: ${why}.`); resolve(0); };
    const timer = setInterval(() => { const why = ended(); if (why) finish(why); }, 2000);
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => finish('it was asked to stop'));
  });
}
