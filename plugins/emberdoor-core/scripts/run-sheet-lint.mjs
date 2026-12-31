#!/usr/bin/env node
/**
 * node run-sheet-lint.mjs <name> [--json]     can this run sheet be used? (ROADMAP M136, REQ-K410B-029)
 * Reads `run-sheets/<name>.json` in the state folder of the project. 0 it can, 1 it cannot, 2 not measured.
 * It gives no permission: `emberdoor decisions` lists what the next run asks for.
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { resolveProjectRoot } from '../lib/emberdoor.mjs';
import { clean } from '../lib/printable.mjs';
import { stateBase } from '../lib/state-folders.mjs';
import { NAME, SHEETS, readSheet } from '../lib/unattended/sheet.mjs';

const args = process.argv.slice(2);
const json = args.includes('--json');
const names = args.filter((a) => a !== '--json');
if (names.length !== 1 || names[0].startsWith('--')) {
  console.error('usage: node run-sheet-lint.mjs <name> [--json]');
  process.exitCode = 2;
} else {
  const root = resolveProjectRoot();
  const [name] = names;
  const there = NAME.test(name) && fs.existsSync(path.join(stateBase(root), SHEETS, `${name}.json`));
  const { problems = [] } = readSheet(root, name);
  const code = !there ? 2 : problems.length ? 1 : 0;
  if (json) console.log(JSON.stringify({ code, sheet: name, problems }));
  else if (code) for (const p of problems) console.error(`${code === 2 ? 'could not measure: ' : ''}${clean(p)}`);
  else console.log(`${name}: the sheet can be used`);
  process.exitCode = code;
}
