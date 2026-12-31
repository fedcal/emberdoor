#!/usr/bin/env node
/**
 * ignore-lines: the lines that keep these registers out of git, and how to see whether they work.
 *
 *   node ignore-lines.mjs [--root <dir>]
 *
 * The registers hold balances, amounts and names. The lines name the folder and not its files, so that they
 * cover a register that is added later, and they name it under every name the state folder has had. The documents of the workpapers are in accounting/.
 *
 * EXIT CODES: 0 printed · 2 the kernel is not there, or an option is not known. Reads no register, runs no
 * git and writes nothing: the person adds the lines. Node >= 22, standard library and the kernel.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { newReport } from '../lib/books.mjs';
import { parseArgs, print } from '../lib/command.mjs';
import { kernel, kernelProblem } from '../lib/kernel.mjs';

const DESCRIPTIONS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'registers');

function lines(root) {
  const state = kernel.stateName(root);
  const files = fs.readdirSync(DESCRIPTIONS).filter((f) => f.endsWith('.json')).sort().map((f) => {
    const { file } = kernel.rowsFile(root, f.slice(0, -5));
    return `${state}/registers/${file ? path.basename(file) : f}`;
  });
  return [
    'Lines for the .gitignore beside the state folder:', '',
    ...kernel.STATE_DIRS.toReversed().flatMap((name) => [`${name}/registers/`, `${name}/accounting/`]), '',
    'They do not cover: the documents the entries and the statements point to, an export of the accounting program, and',
    'the page for the accountant. Those lie where you put them: add their folders too.', '',
    'To see whether they work, run this. Each path must come back; one that does not is not ignored, or git tracks it already:', '',
    `git check-ignore ${[...files, `${state}/accounting/papers/close.md`].join(' ')}`,
  ];
}

const args = parseArgs(process.argv.slice(2), ['root']);
const wrong = kernelProblem ?? args.error ?? (args.rest.length || args.json || args.help ? 'usage: ignore-lines.mjs [--root <dir>]' : null);
if (wrong) process.exitCode = print({ ...newReport(), unmeasured: [wrong] }, false);
else console.log(lines(path.resolve(args.root ?? '.')).join('\n'));
