#!/usr/bin/env node
/**
 * close-file-check: is there a close file for this period, and are its files still the same?
 *
 *   node close-file-check.mjs <period> [--root <dir>] [--on YYYY-MM-DD] [--json]
 *
 * The first question before anything is drawn from a closed period. The close file is the workpaper that
 * `check-close.mjs <period> --workpaper` writes when the period is ready. The newest one counts.
 *
 * EXIT CODES: 0 it is there and unchanged · 1 a file behind it changed afterwards · 2 there is none, or it
 * cannot be read. 2 wins over 1. Writes nothing. Node >= 22, standard library and the kernel.
 */
import { run } from '../lib/command.mjs';
import { closeFile } from '../lib/papers.mjs';

run({
  usage: 'close-file-check.mjs <period> [--root <dir>] [--on YYYY-MM-DD] [--json]',
  names: ['on'],
  words: [1, 1],
  work: ({ root, args }) => closeFile(root, args.rest[0], { on: args.on }).report,
});
