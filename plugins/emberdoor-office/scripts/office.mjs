#!/usr/bin/env node
/**
 * Opens the office as a page on this computer.
 *
 *   node office.mjs --data <folder> [--project <folder>] [--port <n>] [--idle-minutes <n>]
 *
 * It prints one address and starts no browser. It ends by itself: after some minutes with nobody looking, when
 * nothing was recorded for an hour, when the plugin is switched off or removed, or with Ctrl+C. Exit 0 when it was closed, 2 when it could not open.
 */
import { startedDirectly } from '../lib/entry.mjs';
import { readInstalled } from '../lib/installed.mjs';
import { liveRoute } from '../lib/live.mjs';
import { noticeSettings } from '../lib/cli.mjs';
import { watchRecord } from '../lib/notify.mjs';
import { startServer } from '../lib/server.mjs';
import { gone, silent } from '../lib/still-on.mjs';

const USE = 'Use: office.mjs --data <folder> [--project <folder>] [--port <number>] [--idle-minutes <number>]';
const IDLE_MINUTES = 10;

export function readArguments(argv, env = process.env) {
  const options = { data: env.CLAUDE_PLUGIN_DATA || null, project: null, port: 0, idle: IDLE_MINUTES, host: undefined };
  const names = { '--data': 'data', '--project': 'project', '--port': 'port', '--idle-minutes': 'idle', '--host': 'host' };
  for (let i = 0; i < argv.length; i += 2) {
    if (!Object.hasOwn(names, argv[i]) || !argv[i + 1]) return { problem: USE };
    options[names[argv[i]]] = argv[i + 1];
  }
  const port = Number(options.port);
  const idle = Number(options.idle);
  if (!options.data) return { problem: `No data folder was given.\n${USE}` };
  if (!Number.isInteger(port) || port < 0 || port > 65535 || !(idle > 0 && idle <= 1440)) return { problem: USE };
  return { ...options, port, idle };
}

export const why = (e, port) => {
  if (e.code === 'EADDRINUSE') return `Port ${port} is already used by another program. Close it, or choose another one with --port; without --port a free one is taken.`;
  if (e.code === 'EACCES') return `Port ${port} may not be used by this account. Choose one above 1023.`;
  return e.code === 'NOT_LOOPBACK' ? e.message : `The office could not be opened (${e.code ?? 'error'}).`;
};

/** Closes the server when the person or the system asks, and says why it ended. */
export function untilStopped(server) {
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, () => server.close('it was asked to'));
}

async function main(argv) {
  const options = readArguments(argv);
  if (options.problem) { console.error(options.problem); process.exitCode = 2; return; }
  const [ended, forgotten] = [gone(options), silent(options)];
  let server;
  let quiet = () => {};
  try {
    server = await startServer({
      host: options.host, port: options.port, idleMs: options.idle * 60_000, watch: () => ended() ?? forgotten(),
      route: liveRoute({ data: options.data, project: options.project, streams: () => server.streams, inventory: () => readInstalled({ project: options.project }) }),
      onStop: (reason) => { quiet(); console.log(`The office is closed: ${reason}.`); },
    });
  } catch (e) { console.error(why(e, options.port)); process.exitCode = 2; return; }
  untilStopped(server);
  const notice = options.project ? await noticeSettings(options.project) : { on: false };
  if (notice.on) quiet = watchRecord({ data: options.data, project: options.project, afterMs: notice.afterMs, hours: notice.hours });
  console.log(`The office is open on this computer only: ${server.url}`);
  console.log(`Open the whole address in a browser. It closes by itself after ${options.idle} minutes with nobody looking, or after an hour with nothing recorded.`);
}
if (startedDirectly(import.meta.url)) await main(process.argv.slice(2));
