#!/usr/bin/env node
/**
 * The script behind `emberdoor document check <file>`, also run by the kernel check runner.
 *
 *   node scripts/document-check.mjs <file> [--allow <class>]... [--allow-name <name>]...
 *        [--placeholder <text>]... [--placeholders <list file>] [--show]
 *
 * Exit 0: nothing found in the classes looked at (the runner records `review`, never `pass`).
 * Exit 1: something found. Exit 2: could not measure, or a file embedded in it was not opened and
 * `--allow embedded-files` was not given; what was found is still printed. It writes nothing.
 */
import fs from 'node:fs';
import { inspectDocument, CLASSES, NOTES } from '../lib/documents/inspect.mjs';
import { DEFAULT_PLACEHOLDERS } from '../lib/documents/common.mjs';
import { LIMITS } from '../lib/documents/zip.mjs';
import { report, printable, exitCode } from '../lib/documents/report.mjs';
import { decodeText } from '../lib/parse/text.mjs';

function parse(argv) {
  const args = [...argv];
  const options = { allow: [], allowNames: [], show: false, extra: [], list: null, files: [] };
  const value = (flag) => {
    const v = args.shift();
    if (v === undefined || v.startsWith('--')) throw new Error(`${flag} needs a value`);
    return v;
  };
  while (args.length) {
    const a = args.shift();
    if (a === '--show') options.show = true;
    else if (a === '--allow') options.allow.push(...value(a).split(','));
    else if (a === '--allow-name') options.allowNames.push(value(a));
    else if (a === '--placeholder') options.extra.push(value(a));
    else if (a === '--placeholders') options.list = value(a);
    else if (a.startsWith('--')) throw new Error(`unknown option ${a}`);
    else options.files.push(a);
  }
  const names = Object.keys({ ...CLASSES, ...NOTES });
  const unknown = options.allow.find((c) => !names.includes(c));
  if (unknown !== undefined) throw new Error(`unknown class "${unknown}"; the classes are ${names.join(', ')}`);
  if (options.files.length !== 1) throw new Error('give exactly one file');
  return options;
}

/** The terms of a list file, UTF-8 or UTF-16. An empty list would switch the class off unseen. */
function readList(file) {
  const text = decodeText(readBounded(file));
  if (!text.ok) throw new Error(`the placeholder list cannot be read (${text.detail})`);
  const list = text.value.split('\n').map((l) => l.trim()).filter(Boolean);
  if (!list.length) throw new Error('the placeholder list is empty; use --allow placeholders to accept them');
  return list;
}

/** A regular file within the size limit, read once. */
function readBounded(file) {
  const stat = fs.statSync(file);
  if (!stat.isFile()) throw new Error('not a regular file');
  if (stat.size > LIMITS.fileBytes) throw new Error(`the file is larger than ${LIMITS.fileBytes} bytes`);
  return fs.readFileSync(file);
}

function main() {
  const options = parse(process.argv.slice(2));
  const list = options.list === null ? DEFAULT_PLACEHOLDERS : readList(options.list);
  const result = inspectDocument(readBounded(options.files[0]), {
    allow: options.allow, allowNames: options.allowNames, placeholders: [...list, ...options.extra],
  });
  if (!result.ok) {
    console.log(`document check: could not measure (${result.reason}): ${printable(result.detail ?? '')}\nThe file was not checked. Exit 2.`);
    return 2;
  }
  console.log(report(result.value, { show: options.show, allow: options.allow }));
  return exitCode(result.value, options.allow);
}

try {
  process.exitCode = main();
} catch (e) {
  console.log(`document check: could not measure: ${printable(e.message)}\nThe file was not checked. Exit 2.`);
  process.exitCode = 2;
}
