#!/usr/bin/env node
/**
 * Run the test files that prove an exit box of the roadmap, and say when they proved nothing.
 *
 *   node scripts/run-box-tests.mjs <file.test.mjs> [more files]
 *
 * Node's own runner exits 0 on an empty file, on a file whose tests are all skipped, and on a file that
 * ended its process before its last test. This one exits 0 only on proof: for every file named, the
 * runner's own summary says that the file reached its end and that all went well, at least one test
 * ran, and the summary counts as many passed tests as were seen here (lib/box-proof.mjs).
 *
 *   0   every test of every file ran and passed
 *   1   a test failed, or a file crashed: while it was being loaded, or in one of its own hooks
 *   2   could not measure: a file with no test, a test that is skipped, marked to do or expected to
 *       fail, a suite that failed outside its tests, a file that is not there or did not reach its
 *       end, or a runner that did not finish or gives no summary for each file
 *
 * The last line gives the number of tests that ran, of those that prove nothing ("skipped": also those
 * marked to do or expected to fail) and of those failed. Node standard library only.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { proofOf } from './lib/box-proof.mjs';

const REPORTER = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), 'lib', 'box-reporter.mjs')).href;

/** The lines of the reporter, or none: a file that was cut in the middle of a line proves nothing. */
function eventsIn(file) {
  try { return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; }
}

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
    const events = eventsIn(results);
    const of = (kind) => events.filter((e) => e[kind]).map((e) => e[kind]);
    return { status: child.status, results: of('result'), summaries: of('summary') };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
}

function main(args) {
  const files = args.map((f) => path.resolve(f));
  const missing = files.filter((f) => !fs.existsSync(f));
  if (!args.length || args.some((a) => a.startsWith('-')) || missing.length) {
    console.error(missing.length ? `run-box-tests: not there: ${missing.join(', ')}` : 'usage: node scripts/run-box-tests.mjs <file.test.mjs> [more files]');
    return 2;
  }
  const p = proofOf(files, runFiles(files));
  for (const f of p.empty) console.log(`no test ran in ${f}`);
  if (!p.failed) for (const f of p.cut) console.log(`no proof that all of it ran, or not run to its end: ${f}`);
  const verdict = ['the box holds', 'the box does not hold', 'could not measure'][p.code];
  console.log(`${p.ran} test${p.ran === 1 ? '' : 's'} ran, ${p.skipped} skipped, ${p.failed} failed: ${verdict} (exit ${p.code})`);
  return p.code;
}

process.exitCode = main(process.argv.slice(2));
