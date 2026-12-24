#!/usr/bin/env node
/**
 * Compares the unit tests run with Node for Linux (the control) and with Node for Windows under Wine, one TAP file for
 * each test file. Exit 0: the same outcome. 1: something fails only under Wine, to be told apart from Wine's own
 * faults by hand. 2: a file did not finish.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const [control, wine] = process.argv.slice(2);

function read(file) {
  let text = '';
  try { text = readFileSync(file, 'utf8'); } catch { /* a file that did not start: not finished */ }
  const total = (name) => Number(new RegExp(`^# ${name} (\\d+)`, 'm').exec(text)?.[1] ?? NaN);
  const failed = [...text.matchAll(/^\s*not ok \d+ - (.*?)(?: # .*)?$/gm)].map((m) => m[1]);
  return { finished: !Number.isNaN(total('tests')), tests: total('tests') || 0, pass: total('pass') || 0, fail: total('fail') || 0, skipped: total('skipped') || 0, failed };
}

const sums ={ control: { pass: 0, fail: 0, skipped: 0 }, wine: { pass: 0, fail: 0, skipped: 0 } };
const only = [];
const unfinished = [];
for (const name of readdirSync(control).filter((f) => f.endsWith('.tap')).sort()) {
  const a = read(path.join(control, name));
  const b = read(path.join(wine, name));
  for (const [key, seen] of [['control', a], ['wine', b]]) for (const n of ['pass', 'fail', 'skipped']) sums[key][n] += seen[n];
  // A file that dies before a test is run (the emulator under Wine does it) is called failed whole by the runner.
  const died = b.failed.filter((t) => t.endsWith('.test.mjs'));
  if (!b.finished || !a.finished || died.length > 0) unfinished.push(`${name}${a.finished ? ' under Wine' : ' in the control'}`);
  only.push(...b.failed.filter((t) => !a.failed.includes(t) && !died.includes(t)).map((t) => `${name.replace('.tap', '')}: ${t}`));
}

console.log(`control (Linux): ${JSON.stringify(sums.control)}`);
console.log(`Windows Node under Wine (NOT Windows): ${JSON.stringify(sums.wine)}`);
for (const line of only) console.log(`fails only under Wine: ${line}`);
for (const line of unfinished) console.log(`did not finish: ${line}`);
process.exitCode = only.length > 0 ? 1 : unfinished.length > 0 ? 2 : 0;
