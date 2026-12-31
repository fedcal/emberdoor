#!/usr/bin/env node
// check-names.mjs [--root <project>]
// The registers of this plugin name people. It refuses them while git would take them into a commit.
// 0: every one is ignored. 1: one is not. 2: there is none, or git could not say.
import fs from 'node:fs';
import path from 'node:path';
import { startedDirectly } from '../lib/entry.mjs';
import { runGit } from '../lib/safe-git.mjs';
import { stateName } from '../lib/state-folders.mjs';

const REGISTERS = ['skill-needs', 'skill-holders', 'skills-held', 'joiners-leavers', 'access-campaigns', 'access-decisions'];
const files = (root) => REGISTERS.flatMap((id) => ['json', 'csv'].map((ext) => `${stateName(root)}/registers/${id}.${ext}`));
const BOUNDARY = 'It does not read ids or notes: it cannot tell a full name, or a judgement about a person, written there. Read them before anyone else does. It does not look at copies already committed or sent.';

/** git's own exit code: 0 ignored, 1 not ignored, anything else could not say. */
function ignored(root, file) {
  try { runGit(root, ['check-ignore', '-q', '--', file]); return 0; } catch (err) { return err.status ?? 2; }
}

export function run(argv) {
  if (argv.length && (argv.length !== 2 || argv[0] !== '--root')) {
    console.log('could not measure: usage: check-names.mjs [--root <project>]');
    return 2;
  }
  const root = path.resolve(argv[1] ?? '.');
  const found = files(root).filter((f) => fs.existsSync(path.join(root, f)));
  let exposed = 0;
  let unknown = found.length ? 0 : 1;
  if (!found.length) console.log('could not measure: there is no register of people here');
  for (const file of found) {
    const status = ignored(root, file);
    if (status === 0) continue;
    if (status === 1) {
      exposed += 1;
      console.log(`${file} names people and is not ignored by git: add it to your ignore file, or remove it from the index`);
    } else {
      unknown += 1;
      console.log(`could not measure: git cannot say whether ${file} is ignored (is this a git repository?)`);
    }
  }
  if (!exposed && !unknown) console.log(`${found.length} register file(s) of people, each ignored by git.`);
  if (found.length) console.log(`before anybody outside sees ${found.length === 1 ? 'this file' : 'one of these files'}, or a text made from it: privacy review by emberdoor-legal:privacy-engineer`);
  console.log(BOUNDARY);
  return exposed ? 1 : unknown ? 2 : 0;
}

if (startedDirectly(import.meta.url)) process.exitCode = run(process.argv.slice(2));
