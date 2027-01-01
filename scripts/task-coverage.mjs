#!/usr/bin/env node
/**
 * Print real-task coverage per plugin (ROADMAP §2.2, M11).
 *
 *   node scripts/task-coverage.mjs [<plugin>...] [--root <dir>]
 *
 * Reads plugins/<plugin>/references/tasks.json. With no plugin named, every plugin is listed and
 * one without a catalogue is shown as "no catalogue", not as 0/0.
 *
 * EXIT CODES:
 *   0  every catalogue read is sound
 *   1  a catalogue entry points at an asset or test that does not exist, or breaks a rule
 *   2  could not measure: a named plugin or its catalogue is missing or unreadable, no catalogue
 *      exists at all, or the arguments are unusable. 1 wins over 2.
 * The rules are in scripts/lib/task-coverage.mjs.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { taskCoverage, formatReport } from './lib/task-coverage.mjs';
import { visibleLine } from '../plugins/emberdoor-core/lib/printable.mjs';

const USAGE = 'usage: node scripts/task-coverage.mjs [<plugin>...] [--root <dir>]';

function parseArgs(argv) {
  const out = { root: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), plugins: [], help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--help' || a === '-h') out.help = true;
    else if (a === '--root') {
      if (!argv[i + 1] || argv[i + 1].startsWith('--')) return { error: '--root needs a directory' };
      out.root = path.resolve(argv[i += 1]);
    } else if (a.startsWith('-')) return { error: `unknown option ${a}` };
    else out.plugins.push(a);
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
if (args.error) {
  console.log(`task-coverage: ${visibleLine(args.error)}\n${USAGE}`);
  process.exitCode = 2;
} else if (args.help) {
  console.log(USAGE);
} else {
  const { results, exitCode } = taskCoverage(args);
  console.log('Real-task coverage (ROADMAP §2.2)\n');
  for (const line of formatReport(results)) console.log(line);
  if (exitCode === 1) console.log('\nA catalogue entry is broken. Fix the pointer; never delete a task to raise the ratio.');
  if (results.some((r) => r.status === 'could-not-measure') || exitCode === 2) console.log('\nCould not measure everything: see the lines above.');
  process.exitCode = exitCode;
}
