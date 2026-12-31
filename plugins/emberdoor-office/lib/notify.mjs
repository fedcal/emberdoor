/**
 * Tells the person something through the system's own notifications, or with the bell of the terminal where it
 * has none. Nothing is installed and nothing leaves the computer. The sentence is passed as an argument or in
 * the environment, never put into a command.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { attention, budgetNotices, isQuiet } from './attention.mjs';
import { diskReader, follow } from './disk.mjs';
import { view } from './office.mjs';
import { readMetrics } from './project.mjs';
import { emptyTimeline, feed } from './timeline.mjs';

const TITLE = 'Emberdoor';
const TEXT = 'EMBERDOOR_NOTICE';
const BELL = '\u0007';
const PATIENCE_MS = 10_000;
/** Budgets are compared when a session ends, so they are looked at less often than the record. */
const BUDGETS_EVERY = 5;
/** PowerShell's own identity: Windows shows a notification only for a program it knows. */
const SHELL_ID = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe';
const TOAST = [
  '[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null',
  '$t = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)',
  `$x = $t.GetElementsByTagName("text"); $x.Item(0).AppendChild($t.CreateTextNode("${TITLE}")) | Out-Null; $x.Item(1).AppendChild($t.CreateTextNode($env:${TEXT})) | Out-Null`,
  `[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier("${SHELL_ID}").Show([Windows.UI.Notifications.ToastNotification]::new($t))`,
].join('; ');

const WAYS = {
  darwin: { program: 'osascript', args: (text) => ['-e', 'on run argv', '-e', `display notification (item 1 of argv) with title "${TITLE}"`, '-e', 'end run', text] },
  win32: { program: 'powershell.exe', args: () => ['-NoProfile', '-NonInteractive', '-Command', TOAST] },
  linux: { program: 'notify-send', args: (text) => ['--app-name', TITLE, TITLE, text] },
};

const onPath = (program, env = process.env) => (env.PATH ?? env.Path ?? '').split(path.delimiter).filter(Boolean).some((dir) => fs.existsSync(path.join(dir, program)));

/** The notifier of this system, or null when there is none to use. */
export function notifierOf({ platform = process.platform, has = onPath } = {}) {
  const way = Object.hasOwn(WAYS, platform) ? WAYS[platform] : null;
  return way && has(way.program) ? way : null;
}

const start = (program, args, env) => new Promise((resolve) => {
  const child = spawn(program, args, { stdio: 'ignore', windowsHide: true, timeout: PATIENCE_MS, env: { ...process.env, ...env } });
  child.on('error', () => resolve(false));
  child.on('close', (code) => resolve(code === 0));
});

/** Resolves to `system` or `bell`: how it was told. */
export async function tell(text, { notifier = notifierOf(), run = start, out = (line) => process.stderr.write(line) } = {}) {
  if (notifier && (await run(notifier.program, notifier.args(text), { [TEXT]: text }))) return 'system';
  out(`${BELL}${TITLE}: ${text}\n`);
  return 'bell';
}

/**
 * Follows the record, and the budgets of a project when one is given, and tells each thing once. Returns the way
 * to stop. In the quiet hours a thing is let go, not kept for later.
 */
export function watchRecord({ data, project = null, afterMs, hours = null, everyMs = 1000, say = tell, now = Date.now }) {
  const record = follow(data);
  const told = new Set();
  const from = now();
  let timeline = emptyTimeline();
  const tellNew = (notices, at) => {
    for (const { key, text } of notices) {
      told.add(key);
      const clock = new Date(at);
      if (!isQuiet(hours, clock.getHours() * 60 + clock.getMinutes())) say(text);
    }
  };
  let looks = 0;
  let reading = false;
  let over = false;
  const lookAtBudgets = async () => {
    if (!project || reading || looks++ % BUDGETS_EVERY !== 0) return;
    reading = true;
    try {
      const metrics = await readMetrics(diskReader, project);
      if (!over) tellNew(budgetNotices(metrics ?? [], { told, from }), now());
    } catch { /* read again at the next look */ } finally { reading = false; }
  };
  const look = () => {
    lookAtBudgets();
    let news;
    try { news = record.next(); } catch { return; }
    timeline = feed(news.again ? emptyTimeline() : timeline, news.events);
    const at = now();
    tellNew(attention(view(timeline.office, at).sessions, at, { told, from, afterMs }), at);
  };
  look();
  const timer = setInterval(look, everyMs);
  return () => { over = true; clearInterval(timer); };
}
