#!/usr/bin/env node
/**
 * Run one part of the unit tests, the way the macOS and Windows legs of validate.yml do:
 *   node scripts/test-parts.mjs <system> <part>     e.g. windows-latest 2
 * With --list after them, the files of the part are printed and nothing is started.
 * The part is read from scripts/data/test-parts.json. Before anything starts, all the parts of the system are
 * checked: a test file in no part, or in two, ends the run with exit 1. Otherwise the exit code is that of
 * `node --test`. The last lines of the log give the time of each file, which the data file is refreshed from.
 */
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { faultsOf, loadParts, partsOf, testFiles } from './lib/test-parts.mjs';

// Windows starts no process with a longer command line. The other systems take one that is many times longer.
const LONGEST = 30_000;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function filesOf(system, part) {
  const config = loadParts(root);
  const count = config.parts[system];
  if (!count || !(part >= 1 && part <= count)) throw new Error(`there is no part ${part} for ${system}: see scripts/data/test-parts.json`);
  const all = testFiles(root);
  const parts = partsOf(all, count, config.seconds[system], config.otherwise);
  const faults = faultsOf(all, parts);
  if (faults.length) throw new Error(faults.join('\n'));
  process.stderr.write(`part ${part} of ${count}: ${parts[part - 1].length} of ${all.length} test files\n`);
  return parts[part - 1];
}

try {
  const [system, part, option, ...rest] = process.argv.slice(2);
  if ((option !== undefined && option !== '--list') || rest.length) throw new Error('usage: test-parts.mjs <system> <part> [--list]');
  const files = filesOf(system, Number(part));
  if (system.startsWith('windows') && files.join(' ').length > LONGEST) throw new Error('the list of files is too long for one command: add a part');
  if (option === '--list') process.stdout.write(`${files.join('\n')}\n`);
  else {
    const r = spawnSync(process.execPath, ['--test', '--test-timeout=600000',
      '--test-reporter=spec', '--test-reporter-destination=stdout',
      '--test-reporter=./scripts/lib/file-times.mjs', '--test-reporter-destination=stdout',
      ...files], { cwd: root, stdio: 'inherit' });
    if (r.error) throw r.error;
    process.exitCode = r.status ?? 1;
  }
} catch (e) {
  process.stderr.write(`${e.message}\n`);
  process.exitCode = 1;
}
