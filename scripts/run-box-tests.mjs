#!/usr/bin/env node
/**
 * Run the test files that prove an exit box of the roadmap, and say when they proved nothing.
 *
 *   node scripts/run-box-tests.mjs [--limit <seconds>] <file.test.mjs> [more files]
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
 *       end, a runner that did not finish or gives no summary for each file, the time limit reached,
 *       or this script stopped by a signal
 *
 * At the time limit, and when this script is stopped, the runner is ended with everything it started:
 * on Linux and macOS its process group, so a program that a test put in a group of its own stays.
 * Windows has no process groups: `taskkill /T` follows each process to the ones it started, so one whose
 * parent has already ended stays. And a program that is ended there from outside gets no signal it could
 * answer, so then the runner goes on. The same holds everywhere for SIGKILL.
 *
 * The last line gives the number of tests that ran, of those that prove nothing ("skipped": also those
 * marked to do or expected to fail) and of those failed. Node standard library only.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { proofOf } from './lib/box-proof.mjs';

const REPORTER = pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), 'lib', 'box-reporter.mjs')).href;

/** How long all the files together may take, unless `--limit` says otherwise. */
const LIMIT_SECONDS = 15 * 60;
const MAX_LIMIT_SECONDS = 24 * 60 * 60;
/** What a person, a terminal that closes or a pipeline sends to stop a program. */
const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'];

/** The lines of the reporter, or none: a file that was cut in the middle of a line proves nothing. */
function eventsIn(file) {
  try { return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; }
}

/** End a program and everything it started. */
function endTree(child) {
  if (process.platform === 'win32') {
    const tool = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'taskkill.exe');
    spawnSync(tool, ['/T', '/F', '/PID', String(child.pid)], { stdio: 'ignore', windowsHide: true });
    return;
  }
  // The child leads a group of its own, so the minus sign means all of it. No such group: it has ended.
  try { process.kill(-child.pid, 'SIGKILL'); } catch (err) { if (err.code !== 'ESRCH') throw err; }
}

/** Start Node's runner and wait: { status, stopped }, where `stopped` says why it was ended, or is null. */
function runNode(args, env, limit) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, { env, stdio: ['ignore', 'inherit', 'inherit'], detached: process.platform !== 'win32' });
    let stopped = null;
    const stop = (why) => { stopped ??= why; endTree(child); };
    const timer = setTimeout(() => stop(`time limit of ${limit} s`), limit * 1000);
    const handlers = SIGNALS.map((s) => [s, () => stop(`stopped by ${s}`)]);
    for (const [s, h] of handlers) process.on(s, h);
    const done = (status) => {
      clearTimeout(timer);
      for (const [s, h] of handlers) process.off(s, h);
      resolve({ status, stopped });
    };
    child.once('error', () => done(null));
    child.once('exit', done);
  });
}

/** Run the files with Node's runner: what a person reads goes to the screen, the results to a file. */
async function runFiles(files, limit) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-box-'));
  const results = path.join(dir, 'results.jsonl');
  // The first is set inside another `node --test` and changes what the inner runner prints. The second
  // can choose which tests run, so a failing one would go unseen.
  const { NODE_TEST_CONTEXT, NODE_OPTIONS, ...env } = process.env;
  try {
    const { status, stopped } = await runNode([
      '--test', '--test-reporter=spec', '--test-reporter-destination=stdout',
      `--test-reporter=${REPORTER}`, `--test-reporter-destination=${results}`, ...files,
    ], env, limit);
    const events = eventsIn(results);
    const of = (kind) => events.filter((e) => e[kind]).map((e) => e[kind]);
    return { status, stopped, results: of('result'), summaries: of('summary') };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
}

/** The limit in seconds and the names of the files, or a limit of null when it is not one. */
function readArgs(args) {
  if (args[0] !== '--limit') return { limit: LIMIT_SECONDS, names: args };
  const limit = /^[1-9]\d{0,5}$/.test(args[1] ?? '') ? Number(args[1]) : null;
  return { limit: limit <= MAX_LIMIT_SECONDS ? limit : null, names: args.slice(2) };
}

async function main(args) {
  const { limit, names } = readArgs(args);
  const files = names.map((f) => path.resolve(f));
  const usable = limit !== null && names.length > 0 && !names.some((a) => a.startsWith('-'));
  const missing = usable ? files.filter((f) => !fs.existsSync(f)) : [];
  if (!usable || missing.length) {
    console.error(missing.length ? `run-box-tests: not there: ${missing.join(', ')}` : `usage: node scripts/run-box-tests.mjs [--limit <seconds, up to ${MAX_LIMIT_SECONDS}>] <file.test.mjs> [more files]`);
    return 2;
  }
  const run = await runFiles(files, limit);
  const p = proofOf(files, run);
  if (run.stopped) {
    console.log(`${p.ran} test${p.ran === 1 ? '' : 's'} ran before it was ended: could not measure: ${run.stopped} (exit 2)`);
    return 2;
  }
  for (const f of p.empty) console.log(`no test ran in ${f}`);
  if (!p.failed) for (const f of p.cut) console.log(`no proof that all of it ran, or not run to its end: ${f}`);
  const verdict = ['the box holds', 'the box does not hold', 'could not measure'][p.code];
  console.log(`${p.ran} test${p.ran === 1 ? '' : 's'} ran, ${p.skipped} skipped, ${p.failed} failed: ${verdict} (exit ${p.code})`);
  return p.code;
}

process.exitCode = await main(process.argv.slice(2));
