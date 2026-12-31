#!/usr/bin/env node
/** The graph without the kernel: `node graph.mjs --help`. The commands are in lib/cli.mjs. */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { run } from '../lib/cli.mjs';

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await run(process.argv.slice(2));
}
