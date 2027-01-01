#!/usr/bin/env node
/**
 * One part of the end-to-end tests, for a system where they are too long for one job: `node scripts/e2e-part.mjs a|b`.
 * Part `a` is named here, by the time the files took on Windows on 2027-01-01 (window 13 minutes, name 2). Part `b` is
 * every other file of test/e2e, so that a new file is run without anybody remembering it. It runs after `data` and
 * `window`, as `npm run test:e2e` does. Exit 0: the part passed. 1: it did not. 2: no such part.
 */
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = fileURLToPath(new URL('../', import.meta.url));
export const NAMED = Object.freeze(['name.test.mjs', 'window.test.mjs']);

/** The files of each part, from the names of the files of test/e2e. */
export function partsOf(names) {
  const tests = names.filter((name) => name.endsWith('.test.mjs')).toSorted();
  return { a: tests.filter((name) => NAMED.includes(name)), b: tests.filter((name) => !NAMED.includes(name)) };
}

function main(part) {
  const parts = partsOf(readdirSync(path.join(APP, 'test', 'e2e')));
  if (!Object.hasOwn(parts, part ?? '')) { console.error(`usage: e2e-part.mjs ${Object.keys(parts).join('|')}`); process.exitCode = 2; return; }
  const files = parts[part].map((name) => `test/e2e/${name}`);
  spawn(process.execPath, ['--test', '--test-timeout=600000', '--test-concurrency=1', ...files], { cwd: APP, stdio: 'inherit' })
    .once('error', (error) => { console.error(error.message); process.exitCode = 1; })
    .once('exit', (code) => { process.exitCode = code === 0 ? 0 : 1; });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv[2]);
