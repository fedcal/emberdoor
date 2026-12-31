#!/usr/bin/env node
/** The graph without the kernel: `node graph.mjs --help`. The commands are in lib/cli.mjs. */
import { run } from '../lib/cli.mjs';
import { startedDirectly } from '../lib/entry.mjs';

if (startedDirectly(import.meta.url)) {
  process.exitCode = run(process.argv.slice(2));
}
