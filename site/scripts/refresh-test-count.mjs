#!/usr/bin/env node
// Runs the repository's unit tests once and records the result in site/scripts/data/test-count.json.
// gen-status.mjs copies that file into the status data that the home page and the READMEs are checked
// against. The build never runs the suite: refresh the figure here, then commit the file.
//   npm run refresh:tests        (from site/)
//   node site/scripts/refresh-test-count.mjs
// Exit 1 when any test fails: the failure is recorded, so the page cannot claim a clean run, and each
// failing test is printed with its place and error. Node standard library only.
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startedDirectly } from '../../scripts/lib/entry.mjs';
import { repoRoot } from './lib/gen-util.mjs';

const COMMAND = "node --test 'plugins/*/test/*.test.mjs'";
const MAX_LINES_OF_A_RESULT = 12;

/** The figure of a summary line of `node --test`, or null when the line is missing. */
export function summary(output, name) {
  const m = new RegExp(`^(?:# |ℹ )${name} (\\d{1,9})\\s{0,9}$`, 'm').exec(output);
  return m ? Number(m[1]) : null;
}

/** The tests that failed by themselves in TAP output. A group that failed because of a test inside it is left out. */
export function failedTests(tap) {
  const lines = tap.split(/\r?\n/);
  return lines.flatMap((line, i) => {
    const m = /^ {0,200}not ok \d{1,9} - (.{0,1000})$/.exec(line);
    if (!m) return [];
    const details = lines.slice(i + 1, i + 1 + MAX_LINES_OF_A_RESULT);
    const field = (key) => {
      const at = details.findIndex((l) => l.trimStart().startsWith(`${key}: `));
      if (at < 0) return '';
      const value = details[at].trim().slice(key.length + 2);
      // A long message is a block: its first line follows.
      return (/^\|-?$/.test(value) ? details[at + 1] ?? '' : value).trim().replace(/^'|'$/g, '');
    };
    if (field('failureType') === 'subtestsFailed') return [];
    return [{ name: m[1].replace(/\\([#\\])/g, '$1'), place: field('location').replace(`${repoRoot}/`, ''), error: field('error').slice(0, 300) }];
  });
}

function main(argv) {
  // No option exists: an unknown one must not start a run of every test.
  if (argv.length) {
    console.error('usage: node site/scripts/refresh-test-count.mjs (no options)');
    return 2;
  }
  const started = Date.now();
  // The glob is passed to node unexpanded; node --test expands it on every platform. TAP reads the same on every Node.
  const r = spawnSync(process.execPath, ['--test', '--test-timeout=600000', '--test-reporter=tap', 'plugins/*/test/*.test.mjs'], { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 * 1024 * 1024 });
  const out = `${r.stdout}\n${r.stderr}`;
  const pass = summary(out, 'pass');
  const fail = summary(out, 'fail');
  if (pass === null || fail === null) {
    console.error('refresh-test-count: could not read the "pass" and "fail" summary lines of node --test');
    return 2;
  }
  const record = {
    command: COMMAND,
    passed: pass,
    failed: fail,
    date: new Date().toISOString().slice(0, 10),
    platform: { darwin: 'macOS', linux: 'Linux', win32: 'Windows' }[process.platform] ?? process.platform,
    node: process.version,
    seconds: Math.round((Date.now() - started) / 1000),
  };
  writeFileSync(join(repoRoot, 'site', 'scripts', 'data', 'test-count.json'), `${JSON.stringify(record, null, 2)}\n`);
  console.log(`refresh-test-count: ${pass} passed, ${fail} failed on ${record.date} (${record.platform}, ${record.node}, ${record.seconds} s)`);
  for (const f of failedTests(out)) console.error(`FAILED  ${f.name}\n        ${f.place}\n        ${f.error}`);
  return fail > 0 ? 1 : 0;
}

if (startedDirectly(import.meta.url)) process.exitCode = main(process.argv.slice(2));
