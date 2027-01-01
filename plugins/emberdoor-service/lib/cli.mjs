/**
 * What the check scripts of this plugin share on the command line. Pure but for the text they return.
 *
 *   options(argv, { values, flags, usage })   { name: value } or { error }; an unknown word is an error, never skipped
 *   codeOf({ findings, unmeasured })          0 clean, 1 found, 2 not measured; 2 wins over 1
 *   findingLine(f), plain(text)               one line each: a row or a file is data and cannot add lines or move the cursor
 *   rootOf(args)                              the project folder, or { error } when it is not a folder
 */
import fs from 'node:fs';
import path from 'node:path';

import { visibleLine } from './printable.mjs';

export function options(argv, { values = ['root'], flags = ['json'], usage }) {
  const out = Object.fromEntries([['root', '.'], ...flags.map((f) => [f, false])]);
  for (let i = 0; i < argv.length; i += 1) {
    const name = argv[i].startsWith('--') ? argv[i].slice(2) : null;
    if (flags.includes(name)) out[name] = true;
    else if (values.includes(name) && argv[i + 1] !== undefined && !argv[i + 1].startsWith('--')) {
      i += 1;
      out[name] = argv[i];
    } else return { error: `${argv[i]} is not understood. ${usage}` };
  }
  return out;
}

export function rootOf({ root }) {
  const dir = path.resolve(root);
  return fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory() ? { dir } : { error: `${root} is not a folder` };
}

export const codeOf = ({ findings, unmeasured }) => (unmeasured.length ? 2 : findings.length ? 1 : 0);
/** One line, with what redraws or hides written out: the rule of every report (AUTHORING.md 1.9). */
export const plain = (v) => visibleLine(v);
export const findingLine = (f) => `${f.id ?? '(whole register)'}  ${f.rule}: ${f.field ? `${f.field} ` : ''}${f.message}${f.why ? `. ${f.why}` : ''}`;
