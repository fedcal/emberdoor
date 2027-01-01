#!/usr/bin/env node
/**
 * Shows the approaches of a design record as mockups, on this computer, and marks in it the one that is chosen.
 *
 *   node companion.mjs --design <record.json> --mockups <folder> [--project <folder>] [--port <n>] [--idle-minutes <n>]
 *
 * The mockup of an approach is <folder>/<its name in lower case, with dashes>.html; what it may hold is the list in
 * lib/drawing.mjs. It prints one address and
 * starts no browser. Exit 0 when it was closed, 2 when it could not open.
 */
import path from 'node:path';
import { startedDirectly } from '../lib/entry.mjs';
import { CannotShow, companionRoute, drawingOf, fileNameOf, readDesign } from '../lib/mockups.mjs';
import { startServer } from '../lib/server.mjs';
import { gone } from '../lib/still-on.mjs';
import { untilStopped, why } from './office.mjs';

const USE = 'Use: companion.mjs --design <record.json> --mockups <folder> [--project <folder>] [--port <number>] [--idle-minutes <number>]';

export function readArguments(argv) {
  const names = { '--design': 'file', '--mockups': 'mockups', '--project': 'project', '--port': 'port', '--idle-minutes': 'idle', '--host': 'host' };
  const options = { port: 0, idle: 10 };
  for (let i = 0; i < argv.length; i += 2) {
    if (!Object.hasOwn(names, argv[i]) || !argv[i + 1]) throw new CannotShow(USE);
    options[names[argv[i]]] = argv[i + 1];
  }
  const [port, idle] = [Number(options.port), Number(options.idle)];
  if (!options.file || !options.mockups || !Number.isInteger(port) || port < 0 || port > 65535 || !(idle > 0 && idle <= 1440)) throw new CannotShow(USE);
  return { ...options, file: path.resolve(options.file), mockups: path.resolve(options.mockups), port, idle };
}

async function main(argv) {
  let options = { port: 0 };
  try {
    options = readArguments(argv);
    const { approaches } = readDesign(options.file);
    const server = await startServer({
      host: options.host, port: options.port, idleMs: options.idle * 60_000, methods: ['GET', 'POST'], route: companionRoute(options),
      watch: gone({ data: options.mockups, project: options.project }),
      onStop: (reason) => console.log(`The mockups are closed: ${reason}.`),
    });
    untilStopped(server);
    console.log(`The mockups are open on this computer only: ${server.url}`);
    console.log(`They are read from ${options.mockups}: ${approaches.map((a) => fileNameOf(a.name)).join(', ')}`);
    for (const { name } of approaches) { const { fault } = drawingOf(options.mockups, name); if (fault) console.log(`Not shown: ${fileNameOf(name)} holds ${fault}. Only drawings made of plain elements and inline styles are shown.`); }
    console.log(`The page closes by itself after ${options.idle} minutes without use.`);
  } catch (e) {
    console.error(e instanceof CannotShow ? e.message : why(e, options.port));
    process.exitCode = 2;
  }
}
if (startedDirectly(import.meta.url)) await main(process.argv.slice(2));
