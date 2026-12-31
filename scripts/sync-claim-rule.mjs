#!/usr/bin/env node
/**
 * One rule for what needs a source, in two plugins (ROADMAP M181).
 *
 *   node scripts/sync-claim-rule.mjs            # write the copy in emberdoor-growth
 *   node scripts/sync-claim-rule.mjs --check    # write nothing; exit 1 when a copy differs or a second one is found
 *   node scripts/sync-claim-rule.mjs --root DIR # another checkout (the tests use one)
 *
 * Exit 2 when the file that owns the rule cannot be read.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { OWNER, secondCopies, syncCopies } from './lib/claim-rule-copies.mjs';

const args = process.argv.slice(2);
const check = args.includes('--check');
const at = args.indexOf('--root');
const root = at >= 0 ? path.resolve(args[at + 1] ?? '.') : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

try {
  const results = syncCopies(root, { check });
  for (const { file, state } of results) console.log(`  ${state === 'current' ? 'ok ' : check ? '✗  ' : 'sync'} ${file}: ${state}`);
  const second = secondCopies(root);
  for (const file of second) console.log(`  ✗   ${file}: holds a piece of the rule; import it from ${OWNER} or its copy`);
  process.exitCode = second.length || (check && results.some((r) => r.state !== 'current')) ? 1 : 0;
} catch (e) {
  console.log(`  ✗ ${e.message}`);
  process.exitCode = 2;
}
