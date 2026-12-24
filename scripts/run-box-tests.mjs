#!/usr/bin/env node
/**
 * Run the test files that prove an exit box of the roadmap, and say when they proved nothing.
 *
 *   node scripts/run-box-tests.mjs <file.test.mjs> [more files]
 *
 * Node's own runner exits 0 on an empty file and on a file whose tests are all skipped. This one
 * exits 0 only when, in every file named, at least one test ran and none was skipped:
 *
 *   0   every test passed, none was skipped
 *   1   a test failed, or a file crashed
 *   2   could not measure: a file with no test, any test skipped or marked to do, a file that is not
 *       there, or a runner that did not finish
 *
 * The last line gives the number of tests that ran, of those skipped and of those failed.
 * Node standard library only.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';

const REPORTER = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), 'lib', 'box-reporter.mjs')).href;

/** Run the files with Node's runner: what a person reads goes to the screen, the results to a file. */
function runFiles(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-box-'));
  const results = path.join(dir, 'results.jsonl');
  // The first is set inside another `node --test` and changes what the inner runner prints. The second
  // can choose which tests run, so a failing one would go unseen.
  const { NODE_TEST_CONTEXT, NODE_OPTIONS, ...env } = process.env;
  try {
    const child = spawnSync(process.execPath, [
      '--test', '--test-reporter=spec', '--test-reporter-destination=stdout',
      `--test-reporter=${REPORTER}`, `--test-reporter-destination=${results}`, ...files,
    ], { env, stdio: ['ignore', 'inherit', 'inherit'] });
    const lines = fs.existsSync(results) ? fs.readFileSync(results, 'utf8').split('\n').filter(Boolean) : [];
    return { status: child.status, events: lines.map((l) => JSON.parse(l)) };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
}

/** One spelling for one file: links resolved, and no capitals where the system ignores them. */
function sameName(file) {
  const real = fs.existsSync(file) ? fs.realpathSync.native(file) : path.resolve(file);
  return process.platform === 'win32' ? real.toLowerCase() : real;
}

/** Node reports a file with no test as one passed test that has the name of the file. */
const isFileItself = (e) => e.top && !e.suite && path.basename(e.name) === path.basename(e.file ?? e.name) && /\.[cm]?js$/.test(e.name);

function count(files, { status, events }) {
  // A skipped suite counts as one skipped: the runner does not say how many tests it held.
  const skipped = events.filter((e) => e.skipped).length;
  const failed = events.filter((e) => e.failed && !e.suite).length;
  const ran = events.filter((e) => !e.suite && !e.skipped && !isFileItself(e));
  const seen = new Set([...ran, ...events.filter((e) => e.failed)].filter((e) => e.file).map((e) => sameName(e.file)));
  const empty = files.filter((f) => !seen.has(sameName(f)));
  const finished = status === 0 || failed > 0;
  return { ran: ran.length, skipped, failed, empty, finished };
}

function main(args) {
  const files = args.map((f) => path.resolve(f));
  const missing = files.filter((f) => !fs.existsSync(f));
  if (!args.length || args.some((a) => a.startsWith('-')) || missing.length) {
    console.error(missing.length ? `run-box-tests: not there: ${missing.join(', ')}` : 'usage: node scripts/run-box-tests.mjs <file.test.mjs> [more files]');
    return 2;
  }
  const c = count(files, runFiles(files));
  for (const f of c.empty) console.log(`no test ran in ${f}`);
  const code = c.failed ? 1 : c.empty.length || c.skipped || !c.finished ? 2 : 0;
  const verdict = ['the box holds', 'the box does not hold', 'could not measure'][code];
  console.log(`${c.ran} test${c.ran === 1 ? '' : 's'} ran, ${c.skipped} skipped, ${c.failed} failed: ${verdict} (exit ${code})`);
  return code;
}

process.exitCode = main(process.argv.slice(2));
