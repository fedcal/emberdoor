#!/usr/bin/env node
/**
 * Keep the copies of a shared file equal to their source. A plugin installs alone, so it carries its own
 * copy of a small helper; this makes the copies, and notices one that differs.
 *
 *   node scripts/sync-shared.mjs            # rewrite each copy that differs from its source, and make a missing one
 *   node scripts/sync-shared.mjs --check    # write nothing; exit 1 and name each copy that differs or is missing
 *   node scripts/sync-shared.mjs --root DIR # operate on another checkout (tests use a copy)
 *
 * The sources are in scripts/data/shared-files.json. To give a plugin a copy, copy the file once; from
 * then on it is found by its name. A copy that a file imports and that is not there is missing. A file that only shares the name is reported and never overwritten.
 * After a change to a file that a hook imports: node scripts/hook-integrity.mjs --write.
 * Exit 0 every copy is equal, 1 something is left to do, 2 nothing could be checked.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { readList, sharedProblems, sourceFiles } from './lib/shared-files.mjs';

const args = process.argv.slice(2);
const rootAt = args.indexOf('--root');
const unknown = args.filter((a, i) => !['--check', '--root'].includes(a) && (rootAt < 0 || i !== rootAt + 1));
const root = rootAt >= 0 ? path.resolve(args[rootAt + 1] ?? '.') : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function sync(list) {
  const files = sourceFiles(root);
  const problems = sharedProblems(files, list);
  const writable = args.includes('--check') ? [] : problems.filter((p) => p.drifted);
  for (const { file, source } of writable) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), files.get(source));
    console.log(`  wrote ${file} from ${source}`);
  }
  const left = problems.filter((p) => !writable.includes(p));
  for (const p of left) console.log(`  ✗ ${p.file}: ${p.message}`);
  if (!left.length) console.log(`  ok   ${Object.keys(list.sources).length} shared files, every copy is equal`);
  return left.length ? 1 : 0;
}

try {
  const { list, error } = unknown.length ? { error: `unknown argument ${unknown.join(' ')}` } : readList(root);
  if (error) throw new Error(error);
  process.exitCode = sync(list);
} catch (e) {
  console.log(`  ✗ could not check: ${e.message}`);
  process.exitCode = 2;
}
